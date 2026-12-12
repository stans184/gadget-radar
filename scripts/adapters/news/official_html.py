"""Official manufacturer security release & bulletin HTML adapter."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from scripts.adapters.base import parse_iso_date
from scripts.adapters.news.base import BaseNewsAdapter, RawArticle, get_with_retry


def _parse_apple_date(raw: str) -> str | None:
    cleaned = raw.strip()
    for fmt in ("%d %b %Y", "%d %B %Y", "%b %d, %Y", "%B %d, %Y"):
        try:
            return datetime.strptime(cleaned, fmt).replace(tzinfo=timezone.utc).isoformat()
        except ValueError:
            continue
    return parse_iso_date(cleaned)


class OfficialAnnouncementAdapter(BaseNewsAdapter):
    """Parses verified official security release tables (Apple, Android ASB, Samsung Security)."""

    def fetch(self, source_cfg: dict[str, Any], limit: int = 20) -> list[RawArticle]:
        mode = str(source_cfg.get("parser_mode", "apple_security")).lower()
        url = str(source_cfg["url"]).strip()
        resp = get_with_retry(self.client, url)

        if mode == "apple_security":
            return self._parse_apple_security(resp.text, str(resp.url), source_cfg, limit)
        if mode == "android_asb":
            return self._parse_android_asb(resp.text, str(resp.url), source_cfg, limit)
        if mode == "samsung_security":
            return self._parse_samsung_security(resp.text, str(resp.url), source_cfg, limit)

        raise ValueError(f"Unsupported official_html parser_mode: {mode}")

    def _parse_apple_security(
        self, html: str, base_url: str, cfg: dict[str, Any], limit: int
    ) -> list[RawArticle]:
        soup = BeautifulSoup(html, "html.parser")
        rows = soup.select("table tr")[1:]
        articles: list[RawArticle] = []

        for row in rows:
            cols = row.select("td")
            if len(cols) < 3:
                continue
            name_text = cols[0].get_text(" ", strip=True)
            avail_text = cols[1].get_text(" ", strip=True)
            date_text = cols[2].get_text(" ", strip=True)
            if not name_text:
                continue

            link_el = cols[0].select_one("a[href]")
            href = urljoin(base_url, str(link_el["href"])) if link_el else f"{base_url}#{re.sub(r'[^a-z0-9]+', '-', name_text.lower()).strip('-')}"
            published_at = _parse_apple_date(date_text)
            summary = f"Available for: {avail_text} (Released {date_text})"

            articles.append(
                RawArticle(
                    title=f"[Apple Security] {name_text}",
                    url=href,
                    summary=summary,
                    published_at=published_at,
                    source_id=str(cfg["id"]),
                    source_name=str(cfg["name"]),
                    source_type="official",
                    language="en",
                    country="US",
                    default_reliability="S",
                    hint_events=["security_patch", "firmware_stable"],
                    evidence_urls=[href],
                )
            )
            if len(articles) >= limit:
                break

        return articles

    def _parse_android_asb(
        self, html: str, base_url: str, cfg: dict[str, Any], limit: int
    ) -> list[RawArticle]:
        soup = BeautifulSoup(html, "html.parser")
        articles: list[RawArticle] = []
        seen_urls: set[str] = set()

        for a in soup.select('a[href*="/docs/security/bulletin/202"]'):
            href = urljoin(base_url, str(a["href"]))
            m = re.search(r"/bulletin/(\d{4}-\d{2}-\d{2})", href)
            if not m or href in seen_urls:
                continue
            seen_urls.add(href)
            date_str = m.group(1)
            label = a.get_text(" ", strip=True) or f"Android Security Bulletin — {date_str}"
            published_at = parse_iso_date(date_str)

            articles.append(
                RawArticle(
                    title=f"[Android Security Bulletin] {label} ({date_str})",
                    url=href,
                    summary=f"Official Google Android Security Bulletin published for patch level {date_str}.",
                    published_at=published_at,
                    source_id=str(cfg["id"]),
                    source_name=str(cfg["name"]),
                    source_type="official",
                    language="en",
                    country="US",
                    default_reliability="S",
                    hint_events=["security_patch", "security_vulnerability"],
                    evidence_urls=[href],
                )
            )
            if len(articles) >= min(limit, 8):
                break

        return articles

    def _parse_samsung_security(
        self, html: str, base_url: str, cfg: dict[str, Any], limit: int
    ) -> list[RawArticle]:
        soup = BeautifulSoup(html, "html.parser")
        text = soup.get_text("\n")
        articles: list[RawArticle] = []
        seen: set[str] = set()

        # Match official Samsung Monthly Security Maintenance Releases (e.g. "SMR Dec-2026 Release 1")
        for m in re.finditer(
            r"(SMR\s+[A-Za-z]{3,9}[- ]\d{4}(?:\s+Release\s+\d+)?)",
            text,
            re.IGNORECASE,
        ):
            label = re.sub(r"\s+", " ", m.group(1)).strip()
            if label in seen:
                continue
            seen.add(label)

            # Parse month-year for approximate published_at only if valid
            pub_iso: str | None = None
            dm = re.search(r"([A-Za-z]{3})[- ](\d{4})", label)
            if dm:
                try:
                    dt = datetime.strptime(f"01 {dm.group(1)} {dm.group(2)}", "%d %b %Y").replace(
                        tzinfo=timezone.utc
                    )
                    pub_iso = dt.isoformat()
                except ValueError:
                    pub_iso = None

            slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
            url = f"{base_url}#{slug}"
            articles.append(
                RawArticle(
                    title=f"[Samsung Mobile Security] {label}",
                    url=url,
                    summary="Samsung Mobile Security official Android & Galaxy SVE security patch bulletin.",
                    published_at=pub_iso,
                    source_id=str(cfg["id"]),
                    source_name=str(cfg["name"]),
                    source_type="official",
                    language="en",
                    country="KR",
                    default_reliability="S",
                    hint_products=["galaxy-s26-ultra", "galaxy-z-fold-8"],
                    hint_events=["security_patch", "security_vulnerability"],
                    evidence_urls=[base_url],
                )
            )
            if len(articles) >= min(limit, 6):
                break

        return articles
