"""RSS / Atom news adapter for global media and official newsrooms."""

from __future__ import annotations

from typing import Any

import feedparser

from scripts.adapters.base import parse_iso_date, strip_html
from scripts.adapters.news.base import BaseNewsAdapter, RawArticle, get_with_retry


class RssNewsAdapter(BaseNewsAdapter):
    def fetch(self, source_cfg: dict[str, Any], limit: int = 20) -> list[RawArticle]:
        url = str(source_cfg["url"]).strip()
        resp = get_with_retry(self.client, url)
        parsed = feedparser.parse(resp.content)

        if getattr(parsed, "bozo", False) and not parsed.entries:
            raise ValueError(f"RSS parse error for {url}: {parsed.bozo_exception}")

        articles: list[RawArticle] = []
        for entry in parsed.entries[:limit]:
            title = str(entry.get("title") or "").strip()
            link = str(entry.get("link") or "").strip()
            if not title or not link:
                continue

            summary_raw = str(entry.get("summary") or entry.get("description") or "")
            summary = strip_html(summary_raw, max_chars=480)
            # Keep actual publication date or None (never fabricate collected_at as published_at)
            published_at = parse_iso_date(
                entry.get("published") or entry.get("updated") or entry.get("pubDate")
            )
            external_id = str(entry.get("id") or entry.get("guid") or "").strip() or None

            articles.append(
                RawArticle(
                    title=title,
                    url=link,
                    summary=summary,
                    published_at=published_at,
                    source_id=str(source_cfg["id"]),
                    source_name=str(source_cfg["name"]),
                    source_type=str(source_cfg.get("source_type", "professional_media")),
                    language=str(source_cfg.get("lang", "en")),
                    country=str(source_cfg.get("country", "US")),
                    default_reliability=str(source_cfg.get("default_reliability", "B")),
                    external_id=external_id,
                    hint_products=list(source_cfg.get("related_products") or []),
                )
            )
        return articles
