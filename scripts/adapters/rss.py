"""RSS / Atom feed adapter for firmware releases and beta trackers."""

from __future__ import annotations

import re
from typing import Any

import feedparser

from scripts.adapters.base import (
    AdapterResult,
    BaseAdapter,
    ReleaseEntry,
    parse_iso_date,
    strip_html,
)
from scripts.tagging import detect_tags, is_beta_version


class RssAdapter(BaseAdapter):
    """Collects firmware releases from RSS/Atom feeds with optional keyword & regex filtering."""

    def fetch(self, config: dict[str, Any]) -> AdapterResult:
        url = str(config["source"]).strip()
        max_history = int(config.get("max_history", 5))
        beta_only = bool(config.get("beta_only", False))

        filter_keywords: list[str] = []
        if config.get("filter_keyword"):
            filter_keywords.append(str(config["filter_keyword"]))
        if isinstance(config.get("filter_keywords"), list):
            filter_keywords.extend(str(k) for k in config["filter_keywords"])

        exclude_keywords = [str(k).lower() for k in (config.get("exclude_keywords") or [])]
        version_pattern = config.get("version_pattern")

        resp = self.client.get(url)
        resp.raise_for_status()
        parsed = feedparser.parse(resp.content)

        if not parsed.entries:
            raise ValueError(f"RSS feed returned no entries: {url}")

        entries: list[ReleaseEntry] = []
        seen_versions: set[str] = set()

        for item in parsed.entries:
            title = str(item.get("title") or "").strip()
            summary_raw = str(item.get("summary") or item.get("description") or "")
            summary = strip_html(summary_raw, max_chars=1200)
            combined_lower = f"{title} {summary}".lower()

            if filter_keywords and not any(kw.lower() in combined_lower for kw in filter_keywords):
                continue
            if exclude_keywords and any(ex in title.lower() for ex in exclude_keywords):
                continue

            version = title
            if version_pattern:
                m = re.search(version_pattern, f"{title}\n{summary}", re.IGNORECASE)
                if not m:
                    continue
                version = m.group(1).strip() if m.lastindex else m.group(0).strip()

            beta_flag = is_beta_version(version, title)
            if beta_only and not beta_flag:
                continue

            if version in seen_versions:
                continue
            seen_versions.add(version)

            published_at = parse_iso_date(
                item.get("published") or item.get("updated") or item.get("pubDate")
            )
            link = item.get("link") or url
            tags = detect_tags(version=version, title=title, changelog=summary, is_prerelease=beta_flag)

            entries.append(
                ReleaseEntry(
                    version=version,
                    published_at=published_at,
                    url=link,
                    title=title,
                    changelog=summary or title,
                    is_prerelease=beta_flag,
                    tags=tags,
                )
            )
            if len(entries) >= max_history + 1:
                break

        if not entries:
            raise ValueError(f"No matching RSS release entries found in {url}")

        return AdapterResult(latest=entries[0], history=entries[1 : max_history + 1])
