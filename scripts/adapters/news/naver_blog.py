"""Naver Blog public RSS adapter (e.g., 란즈크 yeux1122 and user-registered IT bloggers)."""

from __future__ import annotations

import os
from typing import Any

import feedparser

from scripts.adapters.base import parse_iso_date, strip_html
from scripts.adapters.news.base import BaseNewsAdapter, RawArticle, get_with_retry


class NaverBlogAdapter(BaseNewsAdapter):
    """Collects public Naver Blog posts via official public RSS (rss.blog.naver.com/{blog_id}.xml).

    Optionally supports official Naver Blog Search Open API when blog_id is omitted
    and NAVER_CLIENT_ID / NAVER_CLIENT_SECRET are provided.
    """

    def fetch(self, source_cfg: dict[str, Any], limit: int = 20) -> list[RawArticle]:
        blog_id = str(source_cfg.get("blog_id") or "").strip()
        rss_url = str(source_cfg.get("url") or "").strip()

        if not rss_url and blog_id:
            rss_url = f"https://rss.blog.naver.com/{blog_id}.xml"

        if rss_url and "rss.blog.naver.com" in rss_url:
            return self._fetch_rss(rss_url, source_cfg, limit)

        # Fallback: official Naver Blog Search API if query is configured
        client_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
        client_secret = os.environ.get("NAVER_CLIENT_SECRET", "").strip()
        query = str(source_cfg.get("search_query") or "").strip()
        if query and client_id and client_secret:
            return self._fetch_naver_api(query, client_id, client_secret, source_cfg, limit)

        if rss_url:
            return self._fetch_rss(rss_url, source_cfg, limit)

        raise ValueError(f"Naver blog source '{source_cfg.get('id')}' requires blog_id or RSS url.")

    def _fetch_rss(
        self, rss_url: str, source_cfg: dict[str, Any], limit: int
    ) -> list[RawArticle]:
        resp = get_with_retry(self.client, rss_url)
        parsed = feedparser.parse(resp.content)
        if getattr(parsed, "bozo", False) and not parsed.entries:
            raise ValueError(f"Naver blog RSS parse error ({rss_url}): {parsed.bozo_exception}")

        articles: list[RawArticle] = []
        for entry in parsed.entries[:limit]:
            title = str(entry.get("title") or "").strip()
            link = str(entry.get("link") or "").strip()
            if not title or not link:
                continue

            # Only store concise public excerpt (never republish full copyrighted blog post)
            summary_raw = str(entry.get("summary") or entry.get("description") or "")
            summary = strip_html(summary_raw, max_chars=260)
            published_at = parse_iso_date(
                entry.get("published") or entry.get("updated") or entry.get("pubDate")
            )
            external_id = str(entry.get("guid") or entry.get("id") or "").strip() or None

            articles.append(
                RawArticle(
                    title=title,
                    url=link,
                    summary=summary,
                    published_at=published_at,
                    source_id=str(source_cfg["id"]),
                    source_name=str(source_cfg["name"]),
                    # Naver blogs are always non-official early signal sources
                    source_type=str(source_cfg.get("source_type", "tipster")),
                    language="ko",
                    country="KR",
                    default_reliability=str(source_cfg.get("default_reliability", "C")),
                    external_id=external_id,
                    hint_products=list(source_cfg.get("related_products") or []),
                )
            )
        return articles

    def _fetch_naver_api(
        self,
        query: str,
        client_id: str,
        client_secret: str,
        source_cfg: dict[str, Any],
        limit: int,
    ) -> list[RawArticle]:
        resp = get_with_retry(
            self.client,
            "https://openapi.naver.com/v1/search/blog.json",
            params={"query": query, "display": min(limit, 20), "sort": "date"},
            headers={
                "X-Naver-Client-Id": client_id,
                "X-Naver-Client-Secret": client_secret,
            },
        )
        data = resp.json()
        articles: list[RawArticle] = []
        for item in data.get("items") or []:
            title = strip_html(str(item.get("title") or ""), max_chars=200)
            link = str(item.get("link") or "").strip()
            if not title or not link:
                continue
            summary = strip_html(str(item.get("description") or ""), max_chars=260)
            postdate = str(item.get("postdate") or "")
            pub_iso = (
                parse_iso_date(f"{postdate[:4]}-{postdate[4:6]}-{postdate[6:8]}")
                if len(postdate) == 8
                else None
            )
            articles.append(
                RawArticle(
                    title=title,
                    url=link,
                    summary=summary,
                    published_at=pub_iso,
                    source_id=str(source_cfg["id"]),
                    source_name=str(source_cfg["name"]),
                    source_type=str(source_cfg.get("source_type", "tipster")),
                    language="ko",
                    country="KR",
                    default_reliability=str(source_cfg.get("default_reliability", "C")),
                    hint_products=list(source_cfg.get("related_products") or []),
                )
            )
        return articles
