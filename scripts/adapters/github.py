"""GitHub Releases adapter for open-source firmware tracking."""

from __future__ import annotations

import os
from typing import Any

from scripts.adapters.base import AdapterResult, BaseAdapter, ReleaseEntry, parse_iso_date
from scripts.tagging import detect_tags, is_beta_version


class GitHubReleaseAdapter(BaseAdapter):
    """Collects latest release & history from GitHub Releases REST API."""

    def fetch(self, config: dict[str, Any]) -> AdapterResult:
        repo = str(config["source"]).strip().strip("/")
        include_prerelease = bool(config.get("include_prerelease", True))
        max_history = int(config.get("max_history", 5))

        url = f"https://api.github.com/repos/{repo}/releases"
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
        if token:
            headers["Authorization"] = f"Bearer {token}"

        resp = self.client.get(url, params={"per_page": max(max_history + 5, 10)}, headers=headers)
        resp.raise_for_status()
        releases = resp.json()

        if not isinstance(releases, list):
            raise ValueError(f"Unexpected GitHub API payload for {repo}")

        entries: list[ReleaseEntry] = []
        for rel in releases:
            if not isinstance(rel, dict) or rel.get("draft"):
                continue
            prerelease = bool(rel.get("prerelease", False))
            if prerelease and not include_prerelease:
                continue

            tag_name = str(rel.get("tag_name") or "").strip()
            name = str(rel.get("name") or tag_name).strip()
            version = tag_name or name
            if not version:
                continue

            body = str(rel.get("body") or "").strip()
            if len(body) > 2000:
                body = body[:2000].rstrip() + "..."

            published_at = parse_iso_date(rel.get("published_at") or rel.get("created_at"))
            html_url = rel.get("html_url") or f"https://github.com/{repo}/releases"
            beta_flag = is_beta_version(version, name, prerelease)
            tags = detect_tags(version=version, title=name, changelog=body, is_prerelease=beta_flag)

            entries.append(
                ReleaseEntry(
                    version=version,
                    published_at=published_at,
                    url=html_url,
                    title=name,
                    changelog=body,
                    is_prerelease=beta_flag,
                    tags=tags,
                )
            )
            if len(entries) >= max_history + 1:
                break

        if not entries:
            raise ValueError(f"No matching GitHub releases found for {repo}")

        return AdapterResult(latest=entries[0], history=entries[1 : max_history + 1])
