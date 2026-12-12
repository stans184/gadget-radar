"""Main 15-stage data pipeline for Gadget Radar (v2.0)."""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import logging
import os
from pathlib import Path
import shutil
import sys
import time
from typing import Any

import yaml

# Allow running both `python scripts/fetch.py` and `python -m scripts.fetch`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.adapters import build_adapter  # noqa: E402
from scripts.adapters.base import create_http_client  # noqa: E402
from scripts.adapters.news import build_news_adapter  # noqa: E402
from scripts.adapters.news.base import SourceUnavailableError  # noqa: E402
from scripts.classify import classify_article  # noqa: E402
from scripts.cluster import cluster_articles  # noqa: E402
from scripts.deduplicate import deduplicate_articles  # noqa: E402
from scripts.health import build_health_entry, summarize_health  # noqa: E402
from scripts.normalize import canonicalize_url, compare_versions  # noqa: E402
from scripts.notify import (  # noqa: E402
    build_alert_events,
    detect_new_releases,
    send_notifications,
)
from scripts.reliability import assess_article_reliability  # noqa: E402
from scripts.schema import validate_all_configs  # noqa: E402
from scripts.scoring import score_article, score_issues  # noqa: E402
from scripts.tagging import is_beta_version  # noqa: E402
from scripts.translate import (  # noqa: E402
    KoreanTranslator,
    is_mostly_korean,
    seed_cache_from_existing,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("gadget_radar.fetch")

CONFIG_DIR = ROOT_DIR / "config"
DATA_DIR = ROOT_DIR / "data"
WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"
WEB_PUBLIC_CONFIG_DIR = ROOT_DIR / "web" / "public" / "config"


def load_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def load_json(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Could not load existing %s: %s", path, exc)
        return None


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


def _merge_history(
    new_entries: list[dict[str, Any]],
    prev_entries: list[dict[str, Any]],
    limit: int,
) -> list[dict[str, Any]]:
    merged: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in [*new_entries, *prev_entries]:
        ver = str(item.get("version") or "").strip()
        key = f"{ver}:{item.get('build') or ''}"
        if not ver or key in seen:
            continue
        seen.add(key)
        merged.append(item)
        if len(merged) >= limit:
            break
    return merged


def collect_devices(
    devices_cfg: list[dict[str, Any]],
    prefs: dict[str, Any],
    scoring_cfg: dict[str, Any],
    previous_state: dict[str, Any] | None,
    previous_health: dict[str, Any] | None,
    translator: KoreanTranslator,
    now: datetime,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    now_iso = now.isoformat()
    history_limit = int((scoring_cfg.get("retention") or {}).get("firmware_history_limit", 20))

    owned_ids = set(prefs.get("owned_devices") or [])
    watch_ids = set(prefs.get("watchlist") or [])
    archived_ids = set(prefs.get("archived_devices") or [])

    prev_dev_map = {
        d["id"]: d
        for d in (previous_state or {}).get("devices", [])
        if isinstance(d, dict) and d.get("id")
    }
    prev_stable_health = {
        h["id"]: h
        for h in (previous_health or {}).get("firmware_stable", [])
        if isinstance(h, dict) and h.get("id")
    }
    prev_beta_health = {
        h["id"]: h
        for h in (previous_health or {}).get("firmware_beta", [])
        if isinstance(h, dict) and h.get("id")
    }

    devices_out: list[dict[str, Any]] = []
    stable_health_list: list[dict[str, Any]] = []
    beta_health_list: list[dict[str, Any]] = []

    with create_http_client(timeout=20.0) as client:
        for cfg in devices_cfg:
            dev_id = str(cfg["id"])
            prev = prev_dev_map.get(dev_id, {})
            fw_supported = bool(cfg.get("firmware_supported", True))

            if dev_id in owned_ids:
                lifecycle = "owned"
            elif dev_id in watch_ids:
                lifecycle = "watching"
            elif dev_id in archived_ids:
                lifecycle = "archived"
            else:
                lifecycle = "untracked"

            device_record: dict[str, Any] = {
                "id": dev_id,
                "name": str(cfg["name"]),
                "subtitle": str(cfg.get("subtitle") or ""),
                "brand": str(cfg.get("brand") or ""),
                "product_family": str(cfg.get("product_family") or ""),
                "category": str(cfg.get("category") or "Other"),
                "model_number": cfg.get("model_number"),
                "region": cfg.get("region"),
                "owned": lifecycle == "owned",
                "lifecycle": lifecycle,
                "firmware_supported": fw_supported,
                "aliases": list(cfg.get("aliases") or []),
                "adapter": str(cfg.get("adapter") or "unsupported"),
                "source": str(cfg.get("source") or ""),
                "latest_version": prev.get("latest_version"),
                "build": prev.get("build"),
                "published_at": prev.get("published_at"),
                "release_url": prev.get("release_url") or cfg.get("release_page_url") or cfg.get("source"),
                "title": prev.get("title") or "",
                "changelog": prev.get("changelog") or "",
                "changelog_ko": prev.get("changelog_ko"),
                "is_prerelease": bool(prev.get("is_prerelease", False)),
                "tags": prev.get("tags") or [],
                "history": prev.get("history") or [],
                "beta": prev.get("beta"),
                "health": {},
                "beta_health": None,
            }

            if not fw_supported:
                sh = build_health_entry(
                    entity_id=dev_id,
                    name=device_record["name"],
                    category="firmware_stable",
                    status="unsupported",
                    now=now,
                    prev=prev_stable_health.get(dev_id),
                    error_message="미출시 또는 펌웨어 자동 수집기 미등록 제품 (뉴스·루머 모니터링 지원)",
                )
                device_record["health"] = {
                    "status": "unsupported",
                    "last_checked_at": now_iso,
                    "last_success_at": None,
                    "consecutive_failures": 0,
                    "error": None,
                }
                stable_health_list.append(sh)
                devices_out.append(device_record)
                continue

            # 1. Primary (Stable / Main) Firmware Collection
            adapter_name = str(cfg["adapter"])
            logger.info("Fetching firmware for %s (%s)...", dev_id, adapter_name)
            t0 = time.monotonic()
            try:
                adapter = build_adapter(adapter_name, client)
                cfg_with_limit = {**cfg, "max_history": min(history_limit, 10)}
                res = adapter.fetch(cfg_with_limit)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                latest = res.latest

                latest.changelog_ko = translator.translate(latest.changelog, max_length=1800)
                new_history_dicts: list[dict[str, Any]] = []
                for idx, h in enumerate(res.history):
                    if idx < 3 and h.changelog:
                        h.changelog_ko = translator.translate(h.changelog, max_length=900)
                    new_history_dicts.append(h.to_dict())

                merged_history = _merge_history(
                    new_history_dicts, prev.get("history") or [], history_limit
                )

                sh = build_health_entry(
                    entity_id=dev_id,
                    name=device_record["name"],
                    category="firmware_stable",
                    status="healthy",
                    now=now,
                    prev=prev_stable_health.get(dev_id),
                    collected_count=1 + len(new_history_dicts),
                    response_time_ms=elapsed_ms,
                )
                device_record.update(
                    {
                        "latest_version": latest.version,
                        "build": latest.build,
                        "published_at": latest.published_at,
                        "release_url": latest.url or device_record["release_url"],
                        "title": latest.title,
                        "changelog": latest.changelog,
                        "changelog_ko": latest.changelog_ko,
                        "is_prerelease": latest.is_prerelease,
                        "tags": latest.tags,
                        "history": merged_history,
                        "health": {
                            "status": "ok",
                            "detailed_status": sh["status"],
                            "last_checked_at": now_iso,
                            "last_success_at": sh["last_success_at"],
                            "consecutive_failures": 0,
                            "error": None,
                        },
                    }
                )
                stable_health_list.append(sh)
                logger.info("  ✓ %s -> %s (%dms)", dev_id, latest.version, elapsed_ms)
            except Exception as exc:  # noqa: BLE001
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                sh = build_health_entry(
                    entity_id=dev_id,
                    name=device_record["name"],
                    category="firmware_stable",
                    status="error",
                    now=now,
                    prev=prev_stable_health.get(dev_id) or prev.get("health"),
                    error_type=type(exc).__name__,
                    error_message=str(exc),
                    response_time_ms=elapsed_ms,
                )
                device_record["health"] = {
                    "status": "error",
                    "detailed_status": sh["status"],
                    "last_checked_at": now_iso,
                    "last_success_at": sh["last_success_at"],
                    "consecutive_failures": sh["consecutive_failures"],
                    "error": f"{type(exc).__name__}: {exc}",
                }
                stable_health_list.append(sh)
                logger.warning("  ✗ %s failed (%s): %s", dev_id, type(exc).__name__, exc)

            # 2. Independent Beta Firmware Collection & Health Tracking (Spec Section 13.1/13.4)
            beta_cfg = cfg.get("beta_tracker")
            if isinstance(beta_cfg, dict) and beta_cfg.get("adapter"):
                t_b = time.monotonic()
                try:
                    beta_adapter = build_adapter(str(beta_cfg["adapter"]), client)
                    beta_res = beta_adapter.fetch(beta_cfg)
                    b_elapsed = int((time.monotonic() - t_b) * 1000)
                    beta_latest = beta_res.latest

                    # Data Quality Rule (13.4): never misclassify a stable release as Beta
                    if not is_beta_version(beta_latest.version, beta_latest.title, beta_latest.is_prerelease):
                        raise ValueError(
                            f"Rejected non-beta release '{beta_latest.version}' from beta tracker"
                        )

                    # Data Quality Rule (13.4): don't surface stale beta older than latest stable
                    ver_cmp = compare_versions(beta_latest.version, device_record.get("latest_version"))
                    is_outdated_beta = ver_cmp is not None and ver_cmp < 0

                    beta_latest.changelog_ko = translator.translate(
                        beta_latest.changelog, max_length=1200
                    )
                    beta_dict = beta_latest.to_dict()
                    beta_dict["is_prerelease"] = True
                    beta_dict["is_stale"] = is_outdated_beta
                    if "Beta" not in beta_dict["tags"]:
                        beta_dict["tags"] = ["Beta", *beta_dict["tags"]]
                    beta_dict["checked_at"] = now_iso

                    bh = build_health_entry(
                        entity_id=f"{dev_id}-beta",
                        name=f"{device_record['name']} (Beta)",
                        category="firmware_beta",
                        status="stale" if is_outdated_beta else "healthy",
                        now=now,
                        prev=prev_beta_health.get(f"{dev_id}-beta"),
                        collected_count=1,
                        response_time_ms=b_elapsed,
                    )
                    device_record["beta"] = beta_dict
                    device_record["beta_health"] = bh
                    beta_health_list.append(bh)
                    logger.info("  ✓ %s [Beta] -> %s", dev_id, beta_latest.version)
                except Exception as exc:  # noqa: BLE001
                    b_elapsed = int((time.monotonic() - t_b) * 1000)
                    err_str = str(exc)
                    b_status = "unavailable" if "403" in err_str else "error"
                    bh = build_health_entry(
                        entity_id=f"{dev_id}-beta",
                        name=f"{device_record['name']} (Beta)",
                        category="firmware_beta",
                        status=b_status,
                        now=now,
                        prev=prev_beta_health.get(f"{dev_id}-beta"),
                        error_type=type(exc).__name__,
                        error_message=err_str,
                        response_time_ms=b_elapsed,
                    )
                    device_record["beta_health"] = bh
                    beta_health_list.append(bh)
                    logger.info("  • %s [Beta] %s: %s", dev_id, bh["status"], exc)

            devices_out.append(device_record)

    return devices_out, stable_health_list, beta_health_list


def collect_and_process_news(
    sources_cfg: dict[str, Any],
    devices_cfg: list[dict[str, Any]],
    topics_cfg: dict[str, Any],
    prefs: dict[str, Any],
    scoring_cfg: dict[str, Any],
    previous_news: dict[str, Any] | None,
    previous_health: dict[str, Any] | None,
    translator: KoreanTranslator,
    now: datetime,
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]]]:
    now_iso = now.isoformat()
    retention = scoring_cfg.get("retention") or {}
    general_days = int(retention.get("general_news_days", 14))
    personalized_days = int(retention.get("personalized_news_days", 30))
    max_items = int(retention.get("max_news_items", 200))
    max_issues = int(retention.get("max_issues", 100))
    max_per_source = int((sources_cfg.get("settings") or {}).get("max_items_per_source", 20))

    owned_ids = set(prefs.get("owned_devices") or [])
    watched_ids = set(prefs.get("watchlist") or [])
    watched_topic_ids = set(prefs.get("watched_topics") or [])
    custom_products = list(prefs.get("custom_products") or [])
    enabled_sources = set(prefs.get("enabled_sources") or [])

    prev_source_health = {
        h["id"]: h
        for h in (previous_health or {}).get("news_sources", [])
        if isinstance(h, dict) and h.get("id")
    }

    # Seed retained prior articles (respecting separate retention for personalized vs general news)
    retained_articles: list[dict[str, Any]] = []
    for old in (previous_news or {}).get("items", []):
        if not isinstance(old, dict) or not old.get("url"):
            continue
        is_pers = bool(old.get("is_personalized"))
        cutoff = now - timedelta(days=personalized_days if is_pers else general_days)
        ts_str = old.get("published_at") or old.get("collected_at")
        if ts_str:
            try:
                dt = datetime.fromisoformat(str(ts_str).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt < cutoff:
                    continue
            except ValueError:
                pass
        retained_articles.append(old)

    newly_collected: list[dict[str, Any]] = []
    news_health_list: list[dict[str, Any]] = []

    with create_http_client(timeout=18.0) as client:
        for src in sources_cfg.get("sources") or []:
            sid = str(src["id"])
            sname = str(src["name"])
            adapter_name = str(src.get("adapter", "rss"))
            is_enabled = bool(src.get("enabled", True)) and (
                not enabled_sources or sid in enabled_sources
            )

            if not is_enabled:
                news_health_list.append(
                    build_health_entry(
                        entity_id=sid,
                        name=sname,
                        category="news_source",
                        status="disabled",
                        now=now,
                        prev=prev_source_health.get(sid),
                        extra={
                            "source_type": src.get("source_type"),
                            "country": src.get("country"),
                            "lang": src.get("lang"),
                        },
                    )
                )
                continue

            logger.info("Fetching source %s (%s/%s)...", sname, src.get("country"), adapter_name)
            t0 = time.monotonic()
            try:
                adapter = build_news_adapter(adapter_name, client)
                raw_items = adapter.fetch(src, limit=max_per_source)
                elapsed_ms = int((time.monotonic() - t0) * 1000)

                accepted = 0
                rejected = 0
                for raw in raw_items:
                    if not raw.title or not raw.url:
                        rejected += 1
                        continue
                    canon = canonicalize_url(raw.url)
                    art_id = hashlib.sha256(canon.encode("utf-8")).hexdigest()[:12]
                    newly_collected.append(
                        {
                            "id": art_id,
                            "schema_version": 2,
                            "title": raw.title,
                            "title_ko": raw.title if is_mostly_korean(raw.title) else None,
                            "summary": raw.summary,
                            "summary_ko": raw.summary if (raw.summary and is_mostly_korean(raw.summary)) else None,
                            "url": raw.url,
                            "canonical_url": canon,
                            "external_id": raw.external_id,
                            "source_id": raw.source_id,
                            "source_name": raw.source_name,
                            "source": raw.source_name,  # backward compatibility
                            "source_type": raw.source_type,
                            "language": raw.language,
                            "lang": raw.language,  # backward compatibility
                            "country": raw.country,
                            "published_at": raw.published_at,
                            "collected_at": now_iso,
                            "updated_at": now_iso,
                            "hint_events": raw.hint_events,
                            "evidence_urls": raw.evidence_urls,
                        }
                    )
                    accepted += 1

                news_health_list.append(
                    build_health_entry(
                        entity_id=sid,
                        name=sname,
                        category="news_source",
                        status="healthy",
                        now=now,
                        prev=prev_source_health.get(sid),
                        collected_count=accepted,
                        rejected_count=rejected,
                        response_time_ms=elapsed_ms,
                        extra={
                            "source_type": src.get("source_type"),
                            "country": src.get("country"),
                            "lang": src.get("lang"),
                            "matched_count": accepted,
                        },
                    )
                )
                logger.info("  ✓ %s -> %d items (%dms)", sname, accepted, elapsed_ms)
            except SourceUnavailableError as exc:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                news_health_list.append(
                    build_health_entry(
                        entity_id=sid,
                        name=sname,
                        category="news_source",
                        status=exc.health_status,
                        now=now,
                        prev=prev_source_health.get(sid),
                        error_type=type(exc).__name__,
                        error_message=str(exc),
                        response_time_ms=elapsed_ms,
                        extra={
                            "source_type": src.get("source_type"),
                            "country": src.get("country"),
                            "lang": src.get("lang"),
                            "matched_count": 0,
                        },
                    )
                )
                logger.info("  • %s unavailable: %s", sname, exc)
            except Exception as exc:  # noqa: BLE001
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                news_health_list.append(
                    build_health_entry(
                        entity_id=sid,
                        name=sname,
                        category="news_source",
                        status="error",
                        now=now,
                        prev=prev_source_health.get(sid),
                        error_type=type(exc).__name__,
                        error_message=str(exc),
                        response_time_ms=elapsed_ms,
                        extra={
                            "source_type": src.get("source_type"),
                            "country": src.get("country"),
                            "lang": src.get("lang"),
                            "matched_count": 0,
                        },
                    )
                )
                logger.warning("  ✗ %s failed (%s): %s", sname, type(exc).__name__, exc)

    # Combine new (first so richer/fresh records win) + retained, then exact deduplicate
    combined_articles, dup_removed = deduplicate_articles([*newly_collected, *retained_articles])
    logger.info("Deduplicated articles: %d kept (%d exact duplicates removed).", len(combined_articles), dup_removed)

    # Pre-classify before translating so we prioritize translating personalized & newest items
    for art in combined_articles:
        cls = classify_article(
            str(art.get("title") or ""),
            str(art.get("summary") or ""),
            title_ko=art.get("title_ko"),
            summary_ko=art.get("summary_ko"),
            devices_cfg=devices_cfg,
            custom_products=custom_products,
            topics_cfg=topics_cfg,
            hint_events=art.get("hint_events"),
            owned_ids=owned_ids,
            watched_ids=watched_ids,
            watched_topic_ids=watched_topic_ids,
        )
        art.update(cls)

    # Sort newest first and cap to max_items (prefer personalized + newest)
    combined_articles.sort(
        key=lambda a: (
            a.get("published_at") or a.get("collected_at") or "",
            1 if a.get("is_personalized") else 0,
        ),
        reverse=True,
    )
    kept_articles = combined_articles[:max_items]

    # Translate non-Korean titles & summaries (cached translations cost 0 requests)
    for art in kept_articles:
        if not art.get("title_ko") and art.get("title"):
            art["title_ko"] = translator.translate(str(art["title"]), max_length=300)
        if not art.get("summary_ko") and art.get("summary"):
            art["summary_ko"] = translator.translate(str(art["summary"]), max_length=450)

    # Re-classify once Korean titles are available + assess Reliability
    for art in kept_articles:
        cls = classify_article(
            str(art.get("title") or ""),
            str(art.get("summary") or ""),
            title_ko=art.get("title_ko"),
            summary_ko=art.get("summary_ko"),
            devices_cfg=devices_cfg,
            custom_products=custom_products,
            topics_cfg=topics_cfg,
            hint_events=art.get("hint_events"),
            owned_ids=owned_ids,
            watched_ids=watched_ids,
            watched_topic_ids=watched_topic_ids,
        )
        art.update(cls)
        rel = assess_article_reliability(art)
        art.update(rel)
        # Backward-compatible matched_keywords list for UI tags
        topic_labels = [
            str(t.get("name_ko") or t.get("name") or t.get("id"))
            for t in (topics_cfg.get("topics") or [])
            if t.get("id") in (art.get("topic_ids") or [])
        ]
        art["matched_keywords"] = list(dict.fromkeys([*(art.get("product_families") or []), *topic_labels]))
        art.pop("hint_events", None)

    # Issue Clustering & Citation Tracking
    cluster_cfg = scoring_cfg.get("clustering") or {}
    issues = cluster_articles(
        kept_articles,
        cosine_threshold=float(cluster_cfg.get("cosine_similarity_threshold", 0.32)),
        time_window_days=int(cluster_cfg.get("time_window_days", 7)),
        min_overlap_tokens=int(cluster_cfg.get("min_title_overlap_tokens", 2)),
    )

    # Personalized Importance Scoring (after clustering so corroboration counts are accurate!)
    weights = scoring_cfg.get("importance_weights") or {}
    for art in kept_articles:
        sc = score_article(
            art,
            weights=weights,
            owned_ids=owned_ids,
            watched_ids=watched_ids,
            watched_topic_ids=watched_topic_ids,
            now=now,
        )
        art.update(sc)

    articles_by_id = {a["id"]: a for a in kept_articles}
    score_issues(issues, articles_by_id)
    issues = issues[:max_issues]

    news_payload = {
        "schema_version": 2,
        "updated_at": now_iso,
        "total_items": len(kept_articles),
        "personalized_count": sum(1 for a in kept_articles if a.get("is_personalized")),
        "general_count": sum(1 for a in kept_articles if not a.get("is_personalized")),
        "keywords": [str(t.get("name_ko") or t.get("name")) for t in (topics_cfg.get("topics") or [])],
        "feeds_health": news_health_list,
        "items": kept_articles,
    }

    issues_payload = {
        "schema_version": 2,
        "updated_at": now_iso,
        "total_issues": len(issues),
        "issues": issues,
    }

    return news_payload, issues_payload, news_health_list


def build_briefing(
    devices: list[dict[str, Any]],
    news_payload: dict[str, Any],
    issues_payload: dict[str, Any],
    health_payload: dict[str, Any],
    scoring_cfg: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    briefing_min = int((scoring_cfg.get("display_priority") or {}).get("briefing_min_score", 75))
    items = news_payload.get("items") or []
    issues = issues_payload.get("issues") or []

    security_updates = [
        a["id"]
        for a in items
        if set(a.get("event_types") or []) & {"security_vulnerability", "security_patch"}
    ][:12]

    top_stories = sorted(
        [a for a in items if int(a.get("importance_score", 0)) >= briefing_min],
        key=lambda a: int(a.get("importance_score", 0)),
        reverse=True,
    )[:12]

    unconfirmed_rumors = [
        a["id"]
        for a in items
        if (set(a.get("event_types") or []) & {"rumor", "leak"})
        and a.get("confidence_status") == "unconfirmed"
    ][:10]

    user_issues = [
        iss["id"]
        for iss in issues
        if set(iss.get("event_types") or []) & {"user_issue", "known_defect"}
    ][:10]

    warnings = [
        {
            "id": e["id"],
            "name": e["name"],
            "category": e["category"],
            "status": e["status"],
            "error_message": e.get("error_message"),
        }
        for section in ("firmware_stable", "firmware_beta", "news_sources")
        for e in (health_payload.get(section) or [])
        if e.get("status") in ("error", "stale", "degraded", "unavailable")
    ]

    return {
        "schema_version": 2,
        "updated_at": now.isoformat(),
        "counts": {
            "owned_devices": sum(1 for d in devices if d.get("lifecycle") == "owned"),
            "watched_devices": sum(1 for d in devices if d.get("lifecycle") == "watching"),
            "security_updates": len(security_updates),
            "top_stories": len(top_stories),
            "unconfirmed_rumors": len(unconfirmed_rumors),
            "user_issues": len(user_issues),
            "health_warnings": len(warnings),
        },
        "top_story_ids": [a["id"] for a in top_stories],
        "security_article_ids": security_updates,
        "rumor_article_ids": unconfirmed_rumors,
        "user_issue_ids": user_issues,
        "warnings": warnings,
    }


def sync_to_web_public() -> None:
    if not (ROOT_DIR / "web").exists():
        return
    WEB_PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    for fname in ("state.json", "news.json", "issues.json", "briefing.json", "health.json"):
        src = DATA_DIR / fname
        if src.exists():
            shutil.copy2(src, WEB_PUBLIC_DATA_DIR / fname)

    WEB_PUBLIC_CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    for fname in ("devices.yaml", "sources.yaml", "topics.yaml", "preferences.yaml", "scoring.yaml"):
        src = CONFIG_DIR / fname
        if src.exists():
            shutil.copy2(src, WEB_PUBLIC_CONFIG_DIR / fname)


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Gadget Radar v2 data pipeline.")
    parser.add_argument("--skip-translate", action="store_true", help="Disable Korean auto-translation.")
    parser.add_argument("--skip-notify", action="store_true", help="Disable Discord/Telegram webhooks.")
    parser.add_argument("--dry-run", action="store_true", help="Run without writing output files.")
    args = parser.parse_args()

    config_errors = validate_all_configs(CONFIG_DIR)
    if config_errors:
        for err in config_errors:
            logger.error("Config validation error: %s", err)
        return 1

    pipeline_start = time.monotonic()
    now = datetime.now(timezone.utc)

    devices_cfg = load_yaml(CONFIG_DIR / "devices.yaml").get("devices") or []
    sources_cfg = load_yaml(CONFIG_DIR / "sources.yaml")
    topics_cfg = load_yaml(CONFIG_DIR / "topics.yaml")
    prefs = load_yaml(CONFIG_DIR / "preferences.yaml")
    scoring_cfg = load_yaml(CONFIG_DIR / "scoring.yaml")

    previous_state = load_json(DATA_DIR / "state.json")
    previous_news = load_json(DATA_DIR / "news.json")
    previous_health = load_json(DATA_DIR / "health.json")

    translation_cache = seed_cache_from_existing(previous_state, previous_news)
    translator = KoreanTranslator(
        cache=translation_cache,
        enabled=not args.skip_translate,
        max_requests=260,
    )

    try:
        devices, stable_health, beta_health = collect_devices(
            devices_cfg,
            prefs,
            scoring_cfg,
            previous_state,
            previous_health,
            translator,
            now,
        )
        news_payload, issues_payload, news_health = collect_and_process_news(
            sources_cfg,
            devices_cfg,
            topics_cfg,
            prefs,
            scoring_cfg,
            previous_news,
            previous_health,
            translator,
            now,
        )
        translation_health = translator.health_summary()
    finally:
        translator.close()

    duration_ms = int((time.monotonic() - pipeline_start) * 1000)
    health_payload = summarize_health(
        firmware_stable=stable_health,
        firmware_beta=beta_health,
        news_sources=news_health,
        translation_health=translation_health,
        now=now,
        duration_ms=duration_ms,
    )

    briefing_payload = build_briefing(
        devices, news_payload, issues_payload, health_payload, scoring_cfg, now
    )

    firmware_changes = detect_new_releases(previous_state, devices)
    prev_notified = list((previous_state or {}).get("notified_keys") or [])[-200:]
    alert_events = build_alert_events(
        firmware_changes=firmware_changes,
        issues=issues_payload["issues"],
        health_payload=health_payload,
        notif_prefs=prefs.get("notifications") or {},
        already_notified=set(prev_notified),
        is_initial_run=previous_state is None,
    )

    updated_notified = prev_notified
    if not args.skip_notify and not args.dry_run and alert_events:
        dashboard_url = os.environ.get(
            "DASHBOARD_URL",
            "https://stans184.github.io/gadget-radar/",
        )
        if send_notifications(alert_events, dashboard_url=dashboard_url):
            updated_notified = (prev_notified + [e["event_key"] for e in alert_events])[-200:]

    healthy_devices = sum(
        1 for d in devices if (d.get("health") or {}).get("status") in ("ok", "healthy")
    )
    supported_devices = sum(1 for d in devices if d.get("firmware_supported"))
    state_payload = {
        "schema_version": 2,
        "updated_at": now.isoformat(),
        "summary": {
            "total_devices": len(devices),
            "supported_firmware_devices": supported_devices,
            "healthy_devices": healthy_devices,
            "error_devices": sum(1 for d in devices if (d.get("health") or {}).get("status") == "error"),
            "new_releases_detected": len(firmware_changes),
            "translations_performed": translation_health["requests_made"],
        },
        "notified_keys": updated_notified,
        "devices": devices,
    }

    logger.info(
        "Pipeline complete in %.1fs: %d/%d supported devices healthy, %d news (%d personalized), %d issues, %d translations.",
        duration_ms / 1000.0,
        healthy_devices,
        supported_devices,
        news_payload["total_items"],
        news_payload["personalized_count"],
        issues_payload["total_issues"],
        translation_health["requests_made"],
    )

    if not args.dry_run:
        write_json(DATA_DIR / "state.json", state_payload)
        write_json(DATA_DIR / "news.json", news_payload)
        write_json(DATA_DIR / "issues.json", issues_payload)
        write_json(DATA_DIR / "briefing.json", briefing_payload)
        write_json(DATA_DIR / "health.json", health_payload)
        sync_to_web_public()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
