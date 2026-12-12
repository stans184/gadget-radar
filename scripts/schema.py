"""Schema validation for Gadget Radar YAML configurations and JSON output snapshots."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any
from urllib.parse import urlparse

import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT_DIR / "config"
DATA_DIR = ROOT_DIR / "data"

VALID_FIRMWARE_ADAPTERS = {"github_release", "rss", "html_regex"}
VALID_NEWS_ADAPTERS = {"rss", "official_html", "naver_blog", "naver_cafe", "manual"}
VALID_SOURCE_TYPES = {
    "official",
    "certification",
    "technical_evidence",
    "professional_media",
    "tipster",
    "community",
    "social_media",
    "manual",
}
VALID_RELIABILITY_GRADES = {"S", "A", "B", "C", "D", "U"}
VALID_CONFIDENCE_STATUSES = {
    "official",
    "evidence_supported",
    "independently_corroborated",
    "unconfirmed",
    "disputed",
    "debunked",
    "unknown",
}
VALID_HEALTH_STATUSES = {
    "healthy",
    "degraded",
    "stale",
    "unavailable",
    "unsupported",
    "error",
    "disabled",
    "unknown",
    "ok",  # backward compatibility with v1 state.json
}


def is_valid_http_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:  # noqa: BLE001
        return False


def validate_devices_config(cfg: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    devices = cfg.get("devices")
    if not isinstance(devices, list) or not devices:
        return ["config/devices.yaml: 'devices' must be a non-empty list."]

    seen_ids: set[str] = set()
    for idx, d in enumerate(devices):
        if not isinstance(d, dict):
            errors.append(f"devices[{idx}] must be a mapping.")
            continue
        dev_id = d.get("id")
        if not isinstance(dev_id, str) or not dev_id.strip():
            errors.append(f"devices[{idx}]: missing non-empty string 'id'.")
        elif dev_id in seen_ids:
            errors.append(f"devices[{idx}]: duplicate id '{dev_id}'.")
        else:
            seen_ids.add(dev_id)

        if not isinstance(d.get("name"), str) or not d["name"].strip():
            errors.append(f"devices[{dev_id or idx}]: missing 'name'.")

        fw_supported = bool(d.get("firmware_supported", True))
        if fw_supported:
            adapter = d.get("adapter")
            if adapter not in VALID_FIRMWARE_ADAPTERS:
                errors.append(
                    f"devices[{dev_id}]: unsupported firmware adapter '{adapter}'."
                )
            src = d.get("source")
            if not isinstance(src, str) or not src.strip():
                errors.append(f"devices[{dev_id}]: missing 'source'.")
            elif adapter in {"rss", "html_regex"} and not is_valid_http_url(src):
                errors.append(f"devices[{dev_id}]: invalid URL source '{src}'.")

        beta = d.get("beta_tracker")
        if beta is not None:
            if not isinstance(beta, dict):
                errors.append(f"devices[{dev_id}]: beta_tracker must be a mapping.")
            elif beta.get("adapter") not in VALID_FIRMWARE_ADAPTERS:
                errors.append(
                    f"devices[{dev_id}]: invalid beta_tracker adapter '{beta.get('adapter')}'."
                )

    return errors


def validate_sources_config(cfg: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    sources = cfg.get("sources")
    if not isinstance(sources, list) or not sources:
        return ["config/sources.yaml: 'sources' must be a non-empty list."]

    seen_ids: set[str] = set()
    for idx, s in enumerate(sources):
        if not isinstance(s, dict):
            errors.append(f"sources[{idx}] must be a mapping.")
            continue
        sid = s.get("id")
        if not isinstance(sid, str) or not sid.strip():
            errors.append(f"sources[{idx}]: missing 'id'.")
        elif sid in seen_ids:
            errors.append(f"sources[{idx}]: duplicate id '{sid}'.")
        else:
            seen_ids.add(sid)

        if s.get("source_type") not in VALID_SOURCE_TYPES:
            errors.append(f"sources[{sid}]: invalid source_type '{s.get('source_type')}'.")
        if s.get("adapter") not in VALID_NEWS_ADAPTERS:
            errors.append(f"sources[{sid}]: invalid adapter '{s.get('adapter')}'.")
        if s.get("default_reliability") not in VALID_RELIABILITY_GRADES:
            errors.append(
                f"sources[{sid}]: invalid default_reliability '{s.get('default_reliability')}'."
            )
        url = s.get("url")
        if url and not is_valid_http_url(str(url)):
            errors.append(f"sources[{sid}]: invalid URL '{url}'.")

    return errors


def validate_topics_config(cfg: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    topics = cfg.get("topics")
    if not isinstance(topics, list) or not topics:
        return ["config/topics.yaml: 'topics' must be a non-empty list."]

    seen: set[str] = set()
    for idx, t in enumerate(topics):
        if not isinstance(t, dict):
            errors.append(f"topics[{idx}] must be a mapping.")
            continue
        tid = t.get("id")
        if not isinstance(tid, str) or not tid.strip():
            errors.append(f"topics[{idx}]: missing 'id'.")
        elif tid in seen:
            errors.append(f"topics[{idx}]: duplicate id '{tid}'.")
        else:
            seen.add(tid)
        if not isinstance(t.get("terms"), list) or not t["terms"]:
            errors.append(f"topics[{tid or idx}]: 'terms' must be a non-empty list.")
    return errors


def validate_preferences_config(cfg: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if not isinstance(cfg.get("schema_version"), int):
        errors.append("config/preferences.yaml: 'schema_version' must be an integer.")

    for list_field in (
        "owned_devices",
        "watchlist",
        "archived_devices",
        "custom_products",
        "watched_topics",
        "enabled_sources",
    ):
        val = cfg.get(list_field)
        if val is not None and not isinstance(val, list):
            errors.append(f"config/preferences.yaml: '{list_field}' must be a list.")

    if not isinstance(cfg.get("monitoring_types"), dict):
        errors.append("config/preferences.yaml: 'monitoring_types' must be an object.")

    for idx, cp in enumerate(cfg.get("custom_products") or []):
        if not isinstance(cp, dict) or not cp.get("id") or not cp.get("name"):
            errors.append(f"preferences.custom_products[{idx}]: requires 'id' and 'name'.")

    return errors


def validate_scoring_config(cfg: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    weights = cfg.get("importance_weights")
    if not isinstance(weights, dict):
        return ["config/scoring.yaml: 'importance_weights' must be a mapping."]

    required_keys = ("relevance", "impact", "freshness", "corroboration")
    total = 0.0
    for k in required_keys:
        v = weights.get(k)
        if not isinstance(v, (int, float)) or v < 0:
            errors.append(f"scoring.importance_weights.{k} must be a non-negative number.")
        else:
            total += float(v)
    if abs(total - 1.0) > 0.01:
        errors.append(f"scoring.importance_weights must sum to 1.0 (got {total:.3f}).")

    clustering = cfg.get("clustering") or {}
    thresh = clustering.get("cosine_similarity_threshold", 0.32)
    if not isinstance(thresh, (int, float)) or not (0.0 < float(thresh) <= 1.0):
        errors.append("scoring.clustering.cosine_similarity_threshold must be in (0, 1].")

    return errors


def validate_all_configs(config_dir: Path = CONFIG_DIR) -> list[str]:
    errors: list[str] = []
    checks = [
        ("devices.yaml", validate_devices_config),
        ("sources.yaml", validate_sources_config),
        ("topics.yaml", validate_topics_config),
        ("preferences.yaml", validate_preferences_config),
        ("scoring.yaml", validate_scoring_config),
    ]
    for filename, fn in checks:
        path = config_dir / filename
        if not path.exists():
            errors.append(f"Missing required config file: {path}")
            continue
        try:
            with path.open("r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            errors.extend(fn(data))
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Failed to parse {filename}: {exc}")
    return errors


def validate_data_snapshots(data_dir: Path = DATA_DIR) -> list[str]:
    errors: list[str] = []
    required_files = ("state.json", "news.json", "issues.json", "briefing.json", "health.json")
    loaded: dict[str, Any] = {}

    for fname in required_files:
        path = data_dir / fname
        if not path.exists():
            errors.append(f"Missing data snapshot: {path}")
            continue
        try:
            with path.open("r", encoding="utf-8") as f:
                loaded[fname] = json.load(f)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Invalid JSON in {fname}: {exc}")

    if "state.json" in loaded:
        st = loaded["state.json"]
        if not isinstance(st.get("devices"), list):
            errors.append("state.json: 'devices' must be a list.")

    if "news.json" in loaded:
        nw = loaded["news.json"]
        if not isinstance(nw.get("items"), list):
            errors.append("news.json: 'items' must be a list.")
        else:
            for idx, item in enumerate(nw["items"][:50]):
                if item.get("reliability_grade") not in VALID_RELIABILITY_GRADES:
                    errors.append(f"news.json items[{idx}]: invalid reliability_grade.")
                if item.get("confidence_status") not in VALID_CONFIDENCE_STATUSES:
                    errors.append(f"news.json items[{idx}]: invalid confidence_status.")

    if "issues.json" in loaded:
        iss = loaded["issues.json"]
        if not isinstance(iss.get("issues"), list):
            errors.append("issues.json: 'issues' must be a list.")

    if "briefing.json" in loaded:
        br = loaded["briefing.json"]
        if not isinstance(br.get("updated_at"), str):
            errors.append("briefing.json: missing 'updated_at'.")

    if "health.json" in loaded:
        hl = loaded["health.json"]
        for section in ("firmware_stable", "firmware_beta", "news_sources"):
            if not isinstance(hl.get(section), list):
                errors.append(f"health.json: '{section}' must be a list.")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Gadget Radar configs and data schemas.")
    parser.add_argument("--validate-configs", action="store_true")
    parser.add_argument("--validate-data", action="store_true")
    args = parser.parse_args()

    errors: list[str] = []
    if args.validate_configs or (not args.validate_configs and not args.validate_data):
        errors.extend(validate_all_configs())
    if args.validate_data:
        errors.extend(validate_data_snapshots())

    if errors:
        for err in errors:
            print(f"[SCHEMA ERROR] {err}", file=sys.stderr)
        return 1

    print("Schema validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
