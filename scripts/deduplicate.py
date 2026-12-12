"""Exact deduplication by canonical URL, source external ID, and normalized title hash."""

from __future__ import annotations

from typing import Any

from scripts.normalize import canonicalize_url, title_hash


def deduplicate_articles(articles: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    """Remove exact duplicates while keeping the richer/most recent record.

    Returns (deduplicated_articles, removed_count).
    """
    seen_urls: dict[str, int] = {}
    seen_ext_ids: dict[tuple[str, str], int] = {}
    seen_title_hashes: dict[tuple[str, str], int] = {}

    result: list[dict[str, Any]] = []
    removed = 0

    for art in articles:
        canon = art.get("canonical_url") or canonicalize_url(str(art.get("url") or ""))
        art["canonical_url"] = canon
        sid = str(art.get("source_id") or "")
        ext_id = str(art.get("external_id") or "").strip()
        thash = title_hash(str(art.get("title") or ""))

        dup_idx: int | None = None
        if canon and canon in seen_urls:
            dup_idx = seen_urls[canon]
        elif ext_id and (sid, ext_id) in seen_ext_ids:
            dup_idx = seen_ext_ids[(sid, ext_id)]
        elif thash and (sid, thash) in seen_title_hashes:
            dup_idx = seen_title_hashes[(sid, thash)]

        if dup_idx is not None:
            removed += 1
            # Keep whichever has Korean translation or longer summary
            existing = result[dup_idx]
            if not existing.get("title_ko") and art.get("title_ko"):
                existing["title_ko"] = art["title_ko"]
            if not existing.get("summary_ko") and art.get("summary_ko"):
                existing["summary_ko"] = art["summary_ko"]
            if len(str(art.get("summary") or "")) > len(str(existing.get("summary") or "")):
                existing["summary"] = art["summary"]
            continue

        idx = len(result)
        result.append(art)
        if canon:
            seen_urls[canon] = idx
        if ext_id:
            seen_ext_ids[(sid, ext_id)] = idx
        if thash:
            seen_title_hashes[(sid, thash)] = idx

    return result, removed
