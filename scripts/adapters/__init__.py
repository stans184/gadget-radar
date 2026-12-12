"""Adapter registry for Gadget Firmware Radar."""

from __future__ import annotations

import httpx

from scripts.adapters.base import BaseAdapter
from scripts.adapters.github import GitHubReleaseAdapter
from scripts.adapters.html_parser import HtmlRegexAdapter
from scripts.adapters.rss import RssAdapter


def build_adapter(adapter_name: str, client: httpx.Client) -> BaseAdapter:
    mapping: dict[str, type[BaseAdapter]] = {
        "github_release": GitHubReleaseAdapter,
        "rss": RssAdapter,
        "html_regex": HtmlRegexAdapter,
    }
    cls = mapping.get(adapter_name)
    if cls is None:
        raise ValueError(f"Unknown adapter '{adapter_name}'. Expected one of {sorted(mapping)}")
    return cls(client)
