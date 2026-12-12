"""Main firmware & global gadget news collector for Gadget Firmware Radar."""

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
from typing import Any

import feedparser
import yaml

# Allow running both `python scripts/fetch.py` and `python -m scripts.fetch`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.adapters import build_adapter  # noqa: E402
from scripts.adapters.base import (  # noqa: E402
    create_http_client,
    parse_iso_date,
    strip_html,
)
from scripts.notify import detect_new_releases, send_notifications  # noqa: E402
from scripts.translate import (  # noqa: E402
    KoreanTranslator,
    is_mostly_korean,
    seed_cache_from_existing,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("radar.fetch")

CONFIG_DIR = ROOT_DIR / "config"
DATA_DIR = ROOT_DIR / "data"
WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"


def load_yaml(path: Path) -> dict[str, Any]:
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


def collect_devices(
    devices_cfg: list[dict[str, Any]],
    previous_state: dict[str, Any] | None,
    translator: KoreanTranslator,
    now_iso: str,
) -> list[dict[str, Any]]:
    prev_map = {
        d["id"]: d
        for d in (previous_state or {}).get("devices", [])
        if isinstance(d, dict) and d.get("id")
    }

    results: list[dict[str, Any]] = []
    with create_http_client(timeout=20.0) as client:
        for cfg in devices_cfg:
            dev_id = str(cfg["id"])
            prev = prev_map.get(dev_id, {})
            adapter_name = str(cfg["adapter"])

            logger.info("Fetching firmware for %s (%s)...", dev_id, adapter_name)

            device_record: dict[str, Any] = {
                "id": dev_id,
                "name": str(cfg["name"]),
                "subtitle": str(cfg.get("subtitle") or ""),
                "category": str(cfg.get("category") or "Etc"),
                "owned": bool(cfg.get("owned", True)),
                "adapter": adapter_name,
                "source": str(cfg["source"]),
                "latest_version": prev.get("latest_version"),
                "build": prev.get("build"),
                "published_at": prev.get("published_at"),
                "release_url": prev.get("release_url") or cfg.get("release_page_url") or cfg["source"],
                "title": prev.get("title") or "",
                "changelog": prev.get("changelog") or "",
                "changelog_ko": prev.get("changelog_ko"),
                "is_prerelease": bool(prev.get("is_prerelease", False)),
                "tags": prev.get("tags") or [],
                "history": prev.get("history") or [],
                "beta": prev.get("beta"),
                "health": {},
            }

            try:
                adapter = build_adapter(adapter_name, client)
                res = adapter.fetch(cfg)
                latest = res.latest

                latest.changelog_ko = translator.translate(latest.changelog, max_length=1800)
                history_dicts: list[dict[str, Any]] = []
                for idx, h in enumerate(res.history):
                    # Translate top 3 history entries to keep API calls snappy
                    if idx < 3 and h.changelog:
                        h.changelog_ko = translator.translate(h.changelog, max_length=900)
                    history_dicts.append(h.to_dict())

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
                        "history": history_dicts,
                        "health": {
                            "status": "ok",
                            "last_checked_at": now_iso,
                            "last_success_at": now_iso,
                            "consecutive_failures": 0,
                            "error": None,
                        },
                    }
                )
                logger.info("  ✓ %s -> %s", dev_id, latest.version)
            except Exception as exc:  # noqa: BLE001
                prev_health = prev.get("health") or {}
                failures = int(prev_health.get("consecutive_failures") or 0) + 1
                device_record["health"] = {
                    "status": "error",
                    "last_checked_at": now_iso,
                    "last_success_at": prev_health.get("last_success_at"),
                    "consecutive_failures": failures,
                    "error": f"{type(exc).__name__}: {exc}",
                }
                logger.warning("  ✗ %s failed (%s): %s", dev_id, type(exc).__name__, exc)

            # Optional secondary beta tracker (isolated from primary health)
            beta_cfg = cfg.get("beta_tracker")
            if isinstance(beta_cfg, dict) and beta_cfg.get("adapter"):
                try:
                    beta_adapter = build_adapter(str(beta_cfg["adapter"]), client)
                    beta_res = beta_adapter.fetch(beta_cfg)
                    beta_latest = beta_res.latest
                    beta_latest.changelog_ko = translator.translate(
                        beta_latest.changelog, max_length=1200
                    )
                    beta_dict = beta_latest.to_dict()
                    beta_dict["is_prerelease"] = True
                    if "Beta" not in beta_dict["tags"]:
                        beta_dict["tags"] = ["Beta", *beta_dict["tags"]]
                    beta_dict["checked_at"] = now_iso
                    device_record["beta"] = beta_dict
                    logger.info("  ✓ %s [Beta] -> %s", dev_id, beta_latest.version)
                except Exception as exc:  # noqa: BLE001
                    logger.info("  • %s [Beta] no match / skipped: %s", dev_id, exc)

            results.append(device_record)

    return results


def _match_keywords(text: str, keyword_groups: list[dict[str, Any]]) -> list[str]:
    lowered = text.lower()
    matched: list[str] = []
    for group in keyword_groups:
        label = str(group.get("label") or "").strip()
        terms = group.get("terms") or []
        if not label:
            continue
        if any(str(term).lower() in lowered for term in terms):
            matched.append(label)
    return matched


def collect_news(
    keywords_cfg: dict[str, Any],
    previous_news: dict[str, Any] | None,
    translator: KoreanTranslator,
    now: datetime,
) -> dict[str, Any]:
    settings = keywords_cfg.get("settings") or {}
    retention_days = int(settings.get("retention_days", 14))
    max_items = int(settings.get("max_items", 120))
    max_per_feed = int(settings.get("max_items_per_feed", 20))

    keyword_groups = keywords_cfg.get("keywords") or []
    feeds = keywords_cfg.get("feeds") or []
    cutoff = now - timedelta(days=retention_days)
    now_iso = now.isoformat()

    by_url: dict[str, dict[str, Any]] = {}
    # Seed recent previous articles so brief RSS windows keep full 14-day history
    for old_item in (previous_news or {}).get("items", []):
        if not isinstance(old_item, dict) or not old_item.get("url"):
            continue
        pub_str = old_item.get("published_at")
        if pub_str:
            try:
                pub_dt = datetime.fromisoformat(pub_str.replace("Z", "+00:00"))
                if pub_dt < cutoff:
                    continue
            except ValueError:
                pass
        by_url[str(old_item["url"])] = old_item

    feeds_health: list[dict[str, Any]] = []

    with create_http_client(timeout=18.0) as client:
        for feed in feeds:
            feed_id = str(feed["id"])
            feed_name = str(feed["name"])
            feed_url = str(feed["url"])
            country = str(feed.get("country") or "US")
            lang = str(feed.get("lang") or "en")

            logger.info("Fetching news feed %s (%s/%s)...", feed_name, country, lang)
            matched_count = 0
            try:
                resp = client.get(feed_url)
                resp.raise_for_status()
                parsed = feedparser.parse(resp.content)

                for entry in parsed.entries[:max_per_feed]:
                    title = str(entry.get("title") or "").strip()
                    link = str(entry.get("link") or "").strip()
                    if not title or not link:
                        continue

                    summary_raw = str(entry.get("summary") or entry.get("description") or "")
                    summary = strip_html(summary_raw, max_chars=420)
                    matched_labels = _match_keywords(f"{title}\n{summary}", keyword_groups)
                    if not matched_labels:
                        continue

                    pub_iso = parse_iso_date(
                        entry.get("published") or entry.get("updated") or entry.get("pubDate")
                    ) or now_iso
                    try:
                        pub_dt = datetime.fromisoformat(pub_iso.replace("Z", "+00:00"))
                        if pub_dt < cutoff:
                            continue
                    except ValueError:
                        pass

                    existing = by_url.get(link)
                    item_id = hashlib.sha256(link.encode("utf-8")).hexdigest()[:12]

                    title_ko = existing.get("title_ko") if existing else None
                    summary_ko = existing.get("summary_ko") if existing else None

                    if is_mostly_korean(title):
                        title_ko = title
                    if summary and is_mostly_korean(summary):
                        summary_ko = summary

                    by_url[link] = {
                        "id": item_id,
                        "title": title,
                        "title_ko": title_ko,
                        "summary": summary,
                        "summary_ko": summary_ko,
                        "url": link,
                        "source": feed_name,
                        "source_id": feed_id,
                        "country": country,
                        "lang": lang,
                        "published_at": pub_iso,
                        "matched_keywords": matched_labels,
                    }
                    matched_count += 1

                feeds_health.append(
                    {
                        "id": feed_id,
                        "name": feed_name,
                        "country": country,
                        "lang": lang,
                        "status": "ok",
                        "matched_count": matched_count,
                        "checked_at": now_iso,
                        "error": None,
                    }
                )
                logger.info("  ✓ %s -> %d matched", feed_name, matched_count)
            except Exception as exc:  # noqa: BLE001
                feeds_health.append(
                    {
                        "id": feed_id,
                        "name": feed_name,
                        "country": country,
                        "lang": lang,
                        "status": "error",
                        "matched_count": 0,
                        "checked_at": now_iso,
                        "error": f"{type(exc).__name__}: {exc}",
                    }
                )
                logger.warning("  ✗ Feed %s failed: %s", feed_name, exc)

    # Sort newest first and cap to max_items before translating so we only translate kept items
    items = sorted(
        by_url.values(),
        key=lambda it: it.get("published_at") or "",
        reverse=True,
    )[:max_items]

    # Translate top recent non-Korean articles (cached items cost 0 requests)
    for item in items:
        if not item.get("title_ko") and item.get("title"):
            item["title_ko"] = translator.translate(item["title"], max_length=300)
        if not item.get("summary_ko") and item.get("summary"):
            item["summary_ko"] = translator.translate(item["summary"], max_length=450)

    return {
        "updated_at": now_iso,
        "keywords": [str(k.get("label")) for k in keyword_groups if k.get("label")],
        "total_items": len(items),
        "feeds_health": feeds_health,
        "items": items,
    }


def sync_to_web_public() -> None:
    if (ROOT_DIR / "web").exists():
        WEB_PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
        for fname in ("state.json", "news.json"):
            src = DATA_DIR / fname
            if src.exists():
                shutil.copy2(src, WEB_PUBLIC_DATA_DIR / fname)


def main() -> int:
    parser = argparse.ArgumentParser(description="Collect firmware & global gadget news.")
    parser.add_argument("--skip-translate", action="store_true", help="Disable Korean auto-translation.")
    parser.add_argument("--skip-notify", action="store_true", help="Disable Discord/Telegram webhooks.")
    parser.add_argument("--dry-run", action="store_true", help="Run without writing output files.")
    args = parser.parse_args()

    devices_cfg = load_yaml(CONFIG_DIR / "devices.yaml").get("devices") or []
    keywords_cfg = load_yaml(CONFIG_DIR / "keywords.yaml")

    state_path = DATA_DIR / "state.json"
    news_path = DATA_DIR / "news.json"

    previous_state = load_json(state_path)
    previous_news = load_json(news_path)

    translation_cache = seed_cache_from_existing(previous_state, previous_news)
    translator = KoreanTranslator(
        cache=translation_cache,
        enabled=not args.skip_translate,
        max_requests=260,
    )

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    try:
        devices = collect_devices(devices_cfg, previous_state, translator, now_iso)
        news_payload = collect_news(keywords_cfg, previous_news, translator, now)
    finally:
        translator.close()

    changes = detect_new_releases(previous_state, devices)

    healthy_count = sum(1 for d in devices if (d.get("health") or {}).get("status") == "ok")
    state_payload = {
        "updated_at": now_iso,
        "summary": {
            "total_devices": len(devices),
            "healthy_devices": healthy_count,
            "error_devices": len(devices) - healthy_count,
            "new_releases_detected": len(changes),
            "translations_performed": translator.requests_made,
        },
        "devices": devices,
    }

    logger.info(
        "Collection complete: %d/%d devices healthy, %d news items, %d new translations.",
        healthy_count,
        len(devices),
        len(news_payload["items"]),
        translator.requests_made,
    )

    if not args.dry_run:
        write_json(state_path, state_payload)
        write_json(news_path, news_payload)
        sync_to_web_public()

    if not args.skip_notify and not args.dry_run:
        dashboard_url = os.environ.get(
            "DASHBOARD_URL",
            "https://stans184.github.io/gadget-firmware-radar/",
        )
        send_notifications(changes, dashboard_url=dashboard_url)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
