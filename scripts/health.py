"""Independent Source & Pipeline Health tracking (Stable, Beta, News, Translation, Pipeline)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def compute_data_age_hours(iso_ts: str | None, now: datetime) -> float | None:
    if not iso_ts:
        return None
    try:
        dt = datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return round(max((now - dt).total_seconds() / 3600.0, 0.0), 1)
    except ValueError:
        return None


def build_health_entry(
    *,
    entity_id: str,
    name: str,
    category: str,
    status: str,
    now: datetime,
    prev: dict[str, Any] | None = None,
    error_type: str | None = None,
    error_message: str | None = None,
    collected_count: int = 0,
    rejected_count: int = 0,
    response_time_ms: int | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now_iso = now.isoformat()
    prev = prev or {}

    if status == "healthy":
        last_success_at = now_iso
        consecutive_failures = 0
    else:
        last_success_at = prev.get("last_success_at")
        if status in ("error", "degraded", "unavailable"):
            consecutive_failures = int(prev.get("consecutive_failures") or 0) + 1
        else:
            consecutive_failures = int(prev.get("consecutive_failures") or 0)

    # Mark stale if previous success exists but current run errored
    effective_status = status
    if status == "error" and last_success_at:
        effective_status = "stale" if consecutive_failures < 3 else "error"

    entry: dict[str, Any] = {
        "id": entity_id,
        "name": name,
        "category": category,
        "status": effective_status,
        "last_attempt_at": now_iso,
        "last_success_at": last_success_at,
        "consecutive_failures": consecutive_failures,
        "error_type": error_type,
        "error_message": error_message,
        "collected_count": collected_count,
        "rejected_count": rejected_count,
        "response_time_ms": response_time_ms,
        "data_age_hours": compute_data_age_hours(last_success_at, now),
    }
    if extra:
        entry.update(extra)
    return entry


def summarize_health(
    firmware_stable: list[dict[str, Any]],
    firmware_beta: list[dict[str, Any]],
    news_sources: list[dict[str, Any]],
    translation_health: dict[str, Any],
    now: datetime,
    duration_ms: int,
) -> dict[str, Any]:
    all_entries = firmware_stable + firmware_beta + news_sources
    status_counts: dict[str, int] = {}
    for e in all_entries:
        st = str(e.get("status", "unknown"))
        status_counts[st] = status_counts.get(st, 0) + 1

    has_error = status_counts.get("error", 0) > 0
    has_degraded = (
        status_counts.get("stale", 0) > 0
        or status_counts.get("degraded", 0) > 0
        or status_counts.get("unavailable", 0) > 0
        or translation_health.get("status") == "degraded"
    )
    pipeline_status = "degraded" if (has_error or has_degraded) else "healthy"

    return {
        "schema_version": 2,
        "updated_at": now.isoformat(),
        "pipeline": {
            "status": pipeline_status,
            "duration_ms": duration_ms,
            "status_counts": status_counts,
        },
        "translation": translation_health,
        "firmware_stable": firmware_stable,
        "firmware_beta": firmware_beta,
        "news_sources": news_sources,
    }
