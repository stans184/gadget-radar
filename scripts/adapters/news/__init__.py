"""News & signal source adapter registry."""

from __future__ import annotations

import httpx

from scripts.adapters.news.base import BaseNewsAdapter
from scripts.adapters.news.naver_blog import NaverBlogAdapter
from scripts.adapters.news.naver_cafe import NaverCafeAdapter
from scripts.adapters.news.official_html import OfficialAnnouncementAdapter
from scripts.adapters.news.rss_news import RssNewsAdapter


def build_news_adapter(adapter_name: str, client: httpx.Client) -> BaseNewsAdapter:
    mapping: dict[str, type[BaseNewsAdapter]] = {
        "rss": RssNewsAdapter,
        "official_html": OfficialAnnouncementAdapter,
        "naver_blog": NaverBlogAdapter,
        "naver_cafe": NaverCafeAdapter,
    }
    cls = mapping.get(adapter_name)
    if cls is None:
        raise ValueError(f"Unknown news adapter '{adapter_name}'. Expected one of {sorted(mapping)}")
    return cls(client)
