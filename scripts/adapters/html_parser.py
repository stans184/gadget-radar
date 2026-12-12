"""Static HTML, Samsung FOTA XML/Doc, and JSON API parser adapter."""

from __future__ import annotations

import logging
import re
from typing import Any
from urllib.parse import urljoin
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup

from scripts.adapters.base import (
    AdapterResult,
    BaseAdapter,
    ReleaseEntry,
    parse_iso_date,
    strip_html,
)
from scripts.tagging import detect_tags, is_beta_version

logger = logging.getLogger(__name__)


class HtmlRegexAdapter(BaseAdapter):
    """Extracts firmware versions from static HTML pages, JSON APIs, or Samsung FOTA endpoints."""

    def fetch(self, config: dict[str, Any]) -> AdapterResult:
        fmt = str(config.get("response_format", "html")).lower()
        if fmt == "json":
            return self._fetch_json(config)
        if fmt == "samsung_fota":
            return self._fetch_samsung_fota(config)
        return self._fetch_html(config)

    # ------------------------------------------------------------------
    # 1. JSON API mode (e.g., api.ipsw.me/v4/device/...)
    # ------------------------------------------------------------------
    def _fetch_json(self, config: dict[str, Any]) -> AdapterResult:
        url = str(config["source"]).strip()
        max_history = int(config.get("max_history", 5))
        resp = self.client.get(url)
        resp.raise_for_status()
        data = resp.json()

        items_path = config.get("items_path")
        items: Any = data
        if items_path:
            for part in str(items_path).split("."):
                if isinstance(items, dict):
                    items = items.get(part)
                else:
                    items = None
                    break

        if not isinstance(items, list) or not items:
            raise ValueError(f"JSON items not found at '{items_path}' from {url}")

        signed_only = bool(config.get("signed_only", False))
        filtered = [item for item in items if isinstance(item, dict)]
        if signed_only:
            signed_items = [item for item in filtered if item.get("signed") is True]
            if signed_items:
                filtered = signed_items

        version_field = str(config.get("version_field", "version"))
        build_field = config.get("build_field", "buildid")
        date_field = str(config.get("date_field", "releasedate"))
        url_field = str(config.get("url_field", "url"))
        fallback_page = config.get("release_page_url") or url

        # Sort newest first by parsed release date if available
        filtered.sort(
            key=lambda it: parse_iso_date(it.get(date_field)) or "",
            reverse=True,
        )

        entries: list[ReleaseEntry] = []
        seen_versions: set[str] = set()

        for item in filtered:
            raw_version = str(item.get(version_field) or "").strip()
            if not raw_version:
                continue
            build = str(item.get(build_field) or "").strip() if build_field else None
            dedupe_key = f"{raw_version}:{build or ''}"
            if dedupe_key in seen_versions:
                continue
            seen_versions.add(dedupe_key)

            published_at = parse_iso_date(item.get(date_field))
            entry_url = fallback_page or item.get(url_field)
            beta_flag = is_beta_version(raw_version)

            changelog_lines = [f"Version {raw_version}"]
            if build:
                changelog_lines.append(f"Build: {build}")
            if item.get("signed") is True:
                changelog_lines.append("Status: Officially Signed (Apple)")
            changelog = " · ".join(changelog_lines)

            tags = detect_tags(version=raw_version, changelog=changelog, is_prerelease=beta_flag)

            entries.append(
                ReleaseEntry(
                    version=raw_version,
                    published_at=published_at,
                    url=str(entry_url),
                    title=f"{raw_version} ({build})" if build else raw_version,
                    changelog=changelog,
                    build=build,
                    is_prerelease=beta_flag,
                    tags=tags,
                )
            )
            if len(entries) >= max_history + 1:
                break

        if not entries:
            raise ValueError(f"No firmware entries parsed from JSON {url}")

        return AdapterResult(latest=entries[0], history=entries[1 : max_history + 1])

    # ------------------------------------------------------------------
    # 2. Samsung FOTA XML + Official Samsung Mobile Doc Changelog
    # ------------------------------------------------------------------
    def _fetch_samsung_fota(self, config: dict[str, Any]) -> AdapterResult:
        fota_url = str(config["source"]).strip()
        changelog_url = str(config.get("changelog_url") or "").strip()
        release_page = str(config.get("release_page_url") or changelog_url or fota_url)
        max_history = int(config.get("max_history", 5))

        fota_version: str | None = None
        fota_android: str | None = None

        # Step A: Fetch official Samsung FOTA XML (fast, reliable)
        try:
            fota_resp = self.client.get(fota_url)
            fota_resp.raise_for_status()
            root = ET.fromstring(fota_resp.content)
            latest_el = root.find(".//firmware/version/latest")
            if latest_el is not None and latest_el.text:
                raw_latest = latest_el.text.strip()
                fota_version = raw_latest.split("/")[0].strip()
                fota_android = latest_el.attrib.get("o")
        except Exception as exc:  # noqa: BLE001
            logger.warning("Samsung FOTA XML fetch failed for %s: %s", fota_url, exc)

        # Step B: Fetch Samsung official doc.samsungmobile.com Korean/English changelog
        doc_entries: list[ReleaseEntry] = []
        if changelog_url:
            try:
                doc_entries = self._parse_samsung_doc(changelog_url, max_history + 1)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Samsung doc changelog fetch failed for %s: %s", changelog_url, exc)

        if doc_entries:
            # If FOTA XML has a newer build not yet reflected in doc.html, prepend it
            if fota_version and not any(fota_version in e.version for e in doc_entries):
                android_note = f"Android {fota_android} 공식 펌웨어 (FOTA 서버 감지)" if fota_android else "삼성 공식 FOTA 서버 최신 빌드 감지"
                top = ReleaseEntry(
                    version=fota_version,
                    published_at=None,
                    url=release_page,
                    title=f"{fota_version} (Android {fota_android})" if fota_android else fota_version,
                    changelog=android_note,
                    build=fota_version,
                    is_prerelease=False,
                    tags=detect_tags(version=fota_version, changelog=android_note),
                )
                return AdapterResult(latest=top, history=doc_entries[:max_history])
            return AdapterResult(latest=doc_entries[0], history=doc_entries[1 : max_history + 1])

        if fota_version:
            note = (
                f"Android {fota_android} 공식 펌웨어 빌드 ({fota_version}). "
                "상세 변경 내역은 삼성 공식 업데이트 페이지에서 확인할 수 있습니다."
                if fota_android
                else f"삼성 공식 FOTA 최신 빌드 ({fota_version})."
            )
            entry = ReleaseEntry(
                version=fota_version,
                published_at=None,
                url=release_page,
                title=f"{fota_version} (Android {fota_android})" if fota_android else fota_version,
                changelog=note,
                build=fota_version,
                is_prerelease=False,
                tags=detect_tags(version=fota_version, changelog=note),
            )
            return AdapterResult(latest=entry, history=[])

        raise ValueError(
            f"Samsung firmware unavailable from both FOTA ({fota_url}) and doc ({changelog_url})"
        )

    def _parse_samsung_doc(self, doc_url: str, limit: int) -> list[ReleaseEntry]:
        resp = self.client.get(doc_url)
        resp.raise_for_status()
        html = resp.text

        # doc.samsungmobile.com/MODEL/CSC/doc.html embeds the actual changelog page in
        # <input type='hidden' id='dflt_page' value='../../MODEL/ID/kor.html'> or JS redirect
        soup0 = BeautifulSoup(html, "html.parser")
        final_url = str(resp.url)
        iframe_target: str | None = None

        dflt_input = soup0.find("input", {"id": "dflt_page"})
        if dflt_input and dflt_input.get("value"):
            iframe_target = str(dflt_input["value"]).strip()
        else:
            sel_opt = soup0.select_one("select#sel_lang option[value]")
            if sel_opt and sel_opt.get("value"):
                iframe_target = str(sel_opt["value"]).strip()
            else:
                redirect_match = re.search(
                    r"""(?:window\.location(?:\.href)?\s*=\s*|url=)['"]?([^'">\s]+(?:kor|eng)\.html)['"]?""",
                    html,
                    re.IGNORECASE,
                )
                if redirect_match:
                    iframe_target = redirect_match.group(1)

        if iframe_target:
            target = urljoin(final_url, iframe_target)
            # Prefer Korean changelog if available
            kor_target = re.sub(r"eng\.html$", "kor.html", target)
            r2 = self.client.get(kor_target)
            if r2.status_code != 200 and kor_target != target:
                r2 = self.client.get(target)
            r2.raise_for_status()
            html = r2.text
            final_url = str(r2.url)

        soup = BeautifulSoup(html, "html.parser")
        text = strip_html(html, max_chars=25000)

        # Samsung doc pages contain repeated blocks starting with "빌드 번호 :" or "Build Number :"
        block_splits = re.split(r"(?=(?:빌드\s*번호|Build\s*Number)\s*:)", text)
        entries: list[ReleaseEntry] = []

        for block in block_splits:
            build_m = re.search(
                r"(?:빌드\s*번호|Build\s*Number)\s*:\s*([A-Z0-9]+)",
                block,
                re.IGNORECASE,
            )
            if not build_m:
                continue
            build = build_m.group(1).strip()

            android_m = re.search(
                r"(?:안드로이드\s*버전|Android\s*version)\s*:\s*([^\n]+)",
                block,
                re.IGNORECASE,
            )
            date_m = re.search(
                r"(?:릴리즈\s*일자|Release\s*Date)\s*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})",
                block,
                re.IGNORECASE,
            )
            sec_m = re.search(
                r"(?:보안\s*패치\s*레벨|Security\s*patch\s*level)\s*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})",
                block,
                re.IGNORECASE,
            )

            android_ver = android_m.group(1).strip() if android_m else ""
            published_at = parse_iso_date(date_m.group(1)) if date_m else None
            changelog_clean = block.strip()
            if len(changelog_clean) > 1600:
                changelog_clean = changelog_clean[:1600].rstrip() + "..."

            title_parts = [build]
            if android_ver:
                title_parts.append(f"Android {android_ver}")
            if sec_m:
                title_parts.append(f"보안패치 {sec_m.group(1)}")

            tags = detect_tags(version=build, changelog=changelog_clean)
            entries.append(
                ReleaseEntry(
                    version=build,
                    published_at=published_at,
                    url=final_url,
                    title=" · ".join(title_parts),
                    changelog=changelog_clean,
                    build=build,
                    is_prerelease=False,
                    tags=tags,
                )
            )
            if len(entries) >= limit:
                break

        # Fallback: also inspect structured div rows if split didn't match
        if not entries:
            for row in soup.select(".row, section, article"):
                row_text = row.get_text(" ", strip=True)
                bm = re.search(r"\b(S9\d{2}N[A-Z0-9]{5,}|F9\d{2}N[A-Z0-9]{5,})\b", row_text)
                if bm:
                    build = bm.group(1)
                    entries.append(
                        ReleaseEntry(
                            version=build,
                            published_at=parse_iso_date(row_text),
                            url=final_url,
                            title=build,
                            changelog=row_text[:1000],
                            build=build,
                            tags=detect_tags(version=build, changelog=row_text),
                        )
                    )
                    if len(entries) >= limit:
                        break

        return entries

    # ------------------------------------------------------------------
    # 3. Generic static HTML regex parser (e.g., Nintendo Switch Korea)
    # ------------------------------------------------------------------
    def _fetch_html(self, config: dict[str, Any]) -> AdapterResult:
        url = str(config["source"]).strip()
        pattern = str(config["pattern"])
        css_selector = config.get("css_selector")
        max_history = int(config.get("max_history", 5))
        release_page = str(config.get("release_page_url") or url)

        resp = self.client.get(url)
        resp.raise_for_status()

        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()

        target_node = soup.select_one(css_selector) if css_selector else soup
        if target_node is None:
            raise ValueError(f"CSS selector '{css_selector}' not found on {url}")

        full_text = target_node.get_text("\n")
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in full_text.splitlines()]
        lines = [ln for ln in lines if ln]

        entries: list[ReleaseEntry] = []
        seen: set[str] = set()
        regex = re.compile(pattern, re.IGNORECASE)

        # Walk lines so each matched version captures its surrounding date and changelog bullets
        match_indices: list[tuple[int, str]] = []
        for idx, line in enumerate(lines):
            m = regex.search(line)
            if not m:
                continue
            ver = m.group(1).strip() if m.lastindex else m.group(0).strip()
            if ver not in seen:
                seen.add(ver)
                match_indices.append((idx, ver))
            if len(match_indices) >= max_history + 1:
                break

        if not match_indices:
            raise ValueError(f"Pattern '{pattern}' did not match any text on {url}")

        for pos, (line_idx, ver) in enumerate(match_indices):
            next_idx = (
                match_indices[pos + 1][0]
                if pos + 1 < len(match_indices)
                else min(line_idx + 12, len(lines))
            )
            block_lines = lines[line_idx : min(next_idx, line_idx + 12)]
            block_text = "\n".join(block_lines)
            published_at = parse_iso_date(block_text)
            beta_flag = is_beta_version(ver, block_lines[0])
            tags = detect_tags(version=ver, changelog=block_text, is_prerelease=beta_flag)

            entries.append(
                ReleaseEntry(
                    version=ver,
                    published_at=published_at,
                    url=release_page,
                    title=block_lines[0],
                    changelog=block_text,
                    is_prerelease=beta_flag,
                    tags=tags,
                )
            )

        return AdapterResult(latest=entries[0], history=entries[1 : max_history + 1])
