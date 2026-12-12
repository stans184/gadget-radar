"""Base models and resilient HTTP helpers for news & signal source adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import time
from typing import Any

import httpx


class SourceUnavailableError(RuntimeError):
    """Raised when a source is intentionally unavailable (e.g. missing API key or 403 restriction)."""

    def __init__(self, message: str, status: str = "unavailable") -> None:
        super().__init__(message)
        self.health_status = status


@dataclass
class RawArticle:
    title: str
    url: str
    summary: str = ""
    published_at: str | None = None
    source_id: str = ""
    source_name: str = ""
    source_type: str = "professional_media"
    language: str = "en"
    country: str = "US"
    default_reliability: str = "C"
    external_id: str | None = None
    hint_products: list[str] = field(default_factory=list)
    hint_events: list[str] = field(default_factory=list)
    evidence_urls: list[str] = field(default_factory=list)


def get_with_retry(
    client: httpx.Client,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    max_retries: int = 2,
) -> httpx.Response:
    """Perform HTTP GET with bounded backoff and HTTP 429 Retry-After handling.

    Never attempts to bypass HTTP 401/403 access restrictions.
    """
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = client.get(url, params=params, headers=headers)
            if resp.status_code in (401, 403):
                raise SourceUnavailableError(
                    f"HTTP {resp.status_code} access restricted for {url} (access control respected)",
                    status="unavailable",
                )
            if resp.status_code == 429 and attempt < max_retries:
                retry_after = resp.headers.get("Retry-After")
                delay = min(float(retry_after), 8.0) if retry_after and retry_after.isdigit() else (1.5 * (2**attempt))
                time.sleep(delay)
                continue
            if 500 <= resp.status_code < 600 and attempt < max_retries:
                time.sleep(0.8 * (2**attempt))
                continue
            resp.raise_for_status()
            return resp
        except SourceUnavailableError:
            raise
        except httpx.HTTPStatusError as exc:
            last_exc = exc
            if exc.response.status_code < 500 and exc.response.status_code != 429:
                raise
            if attempt < max_retries:
                time.sleep(0.8 * (2**attempt))
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt < max_retries:
                time.sleep(0.8 * (2**attempt))
    if last_exc:
        raise last_exc
    raise RuntimeError(f"Failed to fetch {url}")


class BaseNewsAdapter(ABC):
    """Contract for all news, official bulletin, blog, and community adapters."""

    def __init__(self, client: httpx.Client) -> None:
        self.client = client

    @abstractmethod
    def fetch(self, source_cfg: dict[str, Any], limit: int = 20) -> list[RawArticle]:
        """Collect normalized RawArticle records from the configured source."""
