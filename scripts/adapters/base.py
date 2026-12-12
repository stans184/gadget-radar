"""Shared data models and HTTP utilities for firmware adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import re
from typing import Any

from bs4 import BeautifulSoup
import httpx

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
}


@dataclass
class ReleaseEntry:
    version: str
    published_at: str | None = None
    url: str | None = None
    title: str = ""
    changelog: str = ""
    changelog_ko: str | None = None
    build: str | None = None
    is_prerelease: bool = False
    tags: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "published_at": self.published_at,
            "url": self.url,
            "title": self.title,
            "changelog": self.changelog,
            "changelog_ko": self.changelog_ko,
            "build": self.build,
            "is_prerelease": self.is_prerelease,
            "tags": self.tags,
        }


@dataclass
class AdapterResult:
    latest: ReleaseEntry
    history: list[ReleaseEntry] = field(default_factory=list)


class BaseAdapter(ABC):
    """Base contract for all firmware collector adapters."""

    def __init__(self, client: httpx.Client) -> None:
        self.client = client

    @abstractmethod
    def fetch(self, config: dict[str, Any]) -> AdapterResult:
        """Fetch latest release and recent history for a single device config."""


def create_http_client(timeout: float = 20.0) -> httpx.Client:
    return httpx.Client(
        timeout=timeout,
        headers=DEFAULT_HEADERS,
        follow_redirects=True,
    )


def strip_html(raw: str, max_chars: int = 1600) -> str:
    """Convert HTML snippet to clean readable plain text."""
    if not raw:
        return ""
    soup = BeautifulSoup(raw, "html.parser")
    for tag in soup(["script", "style"]):
        tag.decompose()
    text = soup.get_text("\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rstrip() + "..."
    return cleaned


def parse_iso_date(value: Any) -> str | None:
    """Normalize various date formats (ISO, RFC2822, YYYY-MM-DD, YYYY.MM.DD) into UTC ISO-8601."""
    if not value:
        return None
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()

    raw = str(value).strip()
    if not raw:
        return None

    # ISO-8601
    try:
        normalized = raw.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except ValueError:
        pass

    # RFC 2822 (RSS pubDate)
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError):
        pass

    # Common YYYY.MM.DD or YYYY/MM/DD or Korean YYYY년 M월 D일
    m = re.search(r"(\d{4})\s*[./년-]\s*(\d{1,2})\s*[./월-]\s*(\d{1,2})", raw)
    if m:
        year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            dt = datetime(year, month, day, tzinfo=timezone.utc)
            return dt.isoformat()
        except ValueError:
            pass

    return None
