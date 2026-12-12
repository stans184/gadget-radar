"""Zero-cost cached Korean translation helper for changelogs and global news."""

from __future__ import annotations

import hashlib
import logging
import re
import time
from typing import Any

import httpx

logger = logging.getLogger(__name__)

HANGUL_RE = re.compile(r"[가-힣]")
LETTER_RE = re.compile(r"[A-Za-z가-힣ぁ-んァ-ン一-龥]")
CLIENTS5_ENDPOINT = "https://clients5.google.com/translate_a/t"
MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get"


def is_mostly_korean(text: str) -> bool:
    """Return True if text is already primarily written in Korean."""
    if not text or not text.strip():
        return True
    letters = LETTER_RE.findall(text)
    if not letters:
        return True
    hangul = HANGUL_RE.findall(text)
    return (len(hangul) / len(letters)) >= 0.25


def content_hash(text: str) -> str:
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()[:16]


def _chunk_text(text: str, max_chars: int = 1200) -> list[str]:
    """Split text into chunks respecting line boundaries."""
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    current: list[str] = []
    current_len = 0

    for line in cleaned.splitlines():
        if len(line) > max_chars:
            if current:
                chunks.append("\n".join(current))
                current = []
                current_len = 0
            for i in range(0, len(line), max_chars):
                chunks.append(line[i : i + max_chars])
            continue

        if current_len + len(line) + 1 > max_chars and current:
            chunks.append("\n".join(current))
            current = [line]
            current_len = len(line)
        else:
            current.append(line)
            current_len += len(line) + 1

    if current:
        chunks.append("\n".join(current))

    return chunks


class KoreanTranslator:
    """Translates non-Korean text to Korean with persisted cache & health telemetry."""

    def __init__(
        self,
        cache: dict[str, str] | None = None,
        enabled: bool = True,
        max_requests: int = 260,
        timeout: float = 10.0,
    ) -> None:
        self.cache: dict[str, str] = dict(cache or {})
        self.enabled = enabled
        self.max_requests = max_requests
        self.requests_made = 0
        self.cache_hits = 0
        self.failures = 0
        self.timeout = timeout
        self._client = httpx.Client(
            timeout=timeout,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                )
            },
            follow_redirects=True,
        )

    def close(self) -> None:
        self._client.close()

    def translate(self, text: str, max_length: int = 2400) -> str | None:
        """Translate text to Korean. Returns original if Korean, cached value if present, or None on failure."""
        if not text or not text.strip():
            return None

        trimmed = text.strip()
        if len(trimmed) > max_length:
            trimmed = trimmed[:max_length].rstrip() + "..."

        if is_mostly_korean(trimmed):
            return trimmed

        key = content_hash(trimmed)
        if key in self.cache:
            self.cache_hits += 1
            return self.cache[key]

        if not self.enabled or self.requests_made >= self.max_requests:
            return None

        chunks = _chunk_text(trimmed, max_chars=1200)
        translated_parts: list[str] = []

        for chunk in chunks:
            if self.requests_made >= self.max_requests:
                return None
            part = self._translate_chunk(chunk)
            if part is None:
                return None
            translated_parts.append(part)
            time.sleep(0.08)

        result = "\n".join(translated_parts).strip()
        if result:
            self.cache[key] = result
            return result
        return None

    def _translate_chunk(self, chunk: str) -> str | None:
        self.requests_made += 1
        try:
            resp = self._client.get(
                CLIENTS5_ENDPOINT,
                params={
                    "client": "dict-chrome-ex",
                    "sl": "auto",
                    "tl": "ko",
                    "q": chunk,
                },
            )
            if resp.status_code == 200:
                payload: Any = resp.json()
                if isinstance(payload, list) and payload:
                    first = payload[0]
                    if isinstance(first, list) and first and isinstance(first[0], str):
                        return first[0].strip() or None
                    if isinstance(first, str):
                        return "".join(p for p in payload if isinstance(p, str)).strip() or None
        except Exception as exc:  # noqa: BLE001
            logger.debug("clients5 translation error (%s): %s", type(exc).__name__, exc)

        if len(chunk) <= 480:
            try:
                resp = self._client.get(
                    MYMEMORY_ENDPOINT,
                    params={"q": chunk, "langpair": "autodetect|ko"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    translated = (data.get("responseData") or {}).get("translatedText")
                    if isinstance(translated, str) and translated.strip():
                        return translated.strip()
            except Exception as exc:  # noqa: BLE001
                logger.warning("Fallback translation failed (%s): %s", type(exc).__name__, exc)

        self.failures += 1
        return None

    def health_summary(self) -> dict[str, Any]:
        if not self.enabled:
            status = "disabled"
        elif self.failures > 0 and self.requests_made > 0 and self.failures >= self.requests_made:
            status = "error"
        elif self.failures > 0:
            status = "degraded"
        else:
            status = "healthy"
        return {
            "status": status,
            "requests_made": self.requests_made,
            "cache_hits": self.cache_hits,
            "failures": self.failures,
        }


def seed_cache_from_existing(
    state_data: dict[str, Any] | None,
    news_data: dict[str, Any] | None,
) -> dict[str, str]:
    """Extract existing original->Korean mappings from saved JSON to avoid re-translating."""
    cache: dict[str, str] = {}

    if state_data and isinstance(state_data.get("devices"), list):
        for device in state_data["devices"]:
            _add_pair(cache, device.get("changelog"), device.get("changelog_ko"))
            for hist in device.get("history") or []:
                _add_pair(cache, hist.get("changelog"), hist.get("changelog_ko"))
            beta = device.get("beta")
            if isinstance(beta, dict):
                _add_pair(cache, beta.get("changelog"), beta.get("changelog_ko"))

    if news_data and isinstance(news_data.get("items"), list):
        for item in news_data["items"]:
            _add_pair(cache, item.get("title"), item.get("title_ko"))
            _add_pair(cache, item.get("summary"), item.get("summary_ko"))

    return cache


def _add_pair(cache: dict[str, str], orig: Any, ko: Any) -> None:
    if isinstance(orig, str) and isinstance(ko, str) and orig.strip() and ko.strip():
        if not is_mostly_korean(orig):
            cache[content_hash(orig)] = ko.strip()
