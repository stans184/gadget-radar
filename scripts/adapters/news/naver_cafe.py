"""Naver Cafe official Open API adapter (public search only, zero login/scraping bypass)."""

from __future__ import annotations

import os
from typing import Any

from scripts.adapters.base import strip_html
from scripts.adapters.news.base import (
    BaseNewsAdapter,
    RawArticle,
    SourceUnavailableError,
    get_with_retry,
)

NAVER_CAFE_API = "https://openapi.naver.com/v1/search/cafearticle.json"


class NaverCafeAdapter(BaseNewsAdapter):
    """Uses official non-login Naver Search Open API for public cafe posts.

    Strictly complies with Naver policies:
    - Never bypasses logins, CAPTCHA, or member-only cafe walls.
    - Only fetches title, public excerpt, cafe name, and original URL.
    - Reports explicit 'unavailable' health status when API credentials are not configured.
    """

    def fetch(self, source_cfg: dict[str, Any], limit: int = 20) -> list[RawArticle]:
        client_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
        client_secret = os.environ.get("NAVER_CLIENT_SECRET", "").strip()

        if not client_id or not client_secret:
            raise SourceUnavailableError(
                "NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 미설정 — 네이버 공식 Search Open API 키 등록 또는 수동 클리핑을 사용하세요.",
                status="unavailable",
            )

        queries = list(source_cfg.get("search_queries") or [])
        if not queries:
            cafe_name = str(source_cfg.get("cafe_name") or source_cfg.get("name") or "").strip()
            if cafe_name:
                queries = [cafe_name]

        cafe_filter = str(source_cfg.get("cafe_name") or "").strip().lower()
        seen_urls: set[str] = set()
        articles: list[RawArticle] = []

        for query in queries:
            resp = get_with_retry(
                self.client,
                NAVER_CAFE_API,
                params={"query": query, "display": min(limit, 15), "sort": "date"},
                headers={
                    "X-Naver-Client-Id": client_id,
                    "X-Naver-Client-Secret": client_secret,
                },
            )
            payload = resp.json()
            for item in payload.get("items") or []:
                link = str(item.get("link") or "").strip()
                title = strip_html(str(item.get("title") or ""), max_chars=200)
                if not link or not title or link in seen_urls:
                    continue

                cafename = str(item.get("cafename") or "")
                # If a target cafe_name is configured, prefer matching cafe posts
                if cafe_filter and cafe_filter not in cafename.lower() and cafe_filter not in query.lower():
                    continue

                seen_urls.add(link)
                summary = strip_html(str(item.get("description") or ""), max_chars=240)
                articles.append(
                    RawArticle(
                        title=title,
                        url=link,
                        summary=f"[{cafename}] {summary}" if cafename else summary,
                        # Naver cafearticle API does not return post timestamp -> honest null
                        published_at=None,
                        source_id=str(source_cfg["id"]),
                        source_name=str(source_cfg["name"]),
                        source_type="community",
                        language="ko",
                        country="KR",
                        default_reliability="D",
                        hint_products=list(source_cfg.get("related_products") or []),
                        hint_events=["user_issue"],
                    )
                )
                if len(articles) >= limit:
                    return articles

        return articles
