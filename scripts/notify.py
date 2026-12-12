"""Discord & Telegram webhook notifications for firmware, security, high-importance issues, and source failures."""

from __future__ import annotations

import logging
import os
from typing import Any

import httpx

logger = logging.getLogger(__name__)


def detect_new_releases(
    previous_state: dict[str, Any] | None,
    current_devices: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Compare previous state.json against newly collected devices and return detected updates."""
    if not previous_state or not isinstance(previous_state.get("devices"), list):
        # First-ever run: skip flooding webhooks with every initial device
        return []

    prev_map = {
        d["id"]: d
        for d in previous_state["devices"]
        if isinstance(d, dict) and d.get("id")
    }

    changes: list[dict[str, Any]] = []
    for dev in current_devices:
        dev_id = dev.get("id")
        prev = prev_map.get(dev_id)
        if not prev:
            continue

        # 1. Primary (stable / main) release change
        new_ver = dev.get("latest_version")
        old_ver = prev.get("latest_version")
        health_status = (dev.get("health") or {}).get("status")
        if (
            new_ver
            and old_ver
            and new_ver != old_ver
            and health_status in ("ok", "healthy")
        ):
            channel = "Beta" if dev.get("is_prerelease") else "Stable"
            changes.append(
                {
                    "event_key": f"fw:{dev_id}:{channel}:{new_ver}",
                    "kind": "firmware_beta" if channel == "Beta" else "firmware_stable",
                    "device_id": dev_id,
                    "device_name": dev.get("name", dev_id),
                    "category": dev.get("category", ""),
                    "channel": channel,
                    "old_version": old_ver,
                    "new_version": new_ver,
                    "url": dev.get("release_url"),
                    "tags": dev.get("tags") or [],
                    "unconfirmed": False,
                    "summary": (dev.get("changelog_ko") or dev.get("changelog") or "")[:240],
                }
            )

        # 2. Dedicated beta tracker change
        new_beta = dev.get("beta") or {}
        old_beta = prev.get("beta") or {}
        new_beta_ver = new_beta.get("version")
        old_beta_ver = old_beta.get("version")
        if new_beta_ver and old_beta_ver and new_beta_ver != old_beta_ver:
            changes.append(
                {
                    "event_key": f"fw:{dev_id}:Beta:{new_beta_ver}",
                    "kind": "firmware_beta",
                    "device_id": dev_id,
                    "device_name": dev.get("name", dev_id),
                    "category": dev.get("category", ""),
                    "channel": "Beta",
                    "old_version": old_beta_ver,
                    "new_version": new_beta_ver,
                    "url": new_beta.get("url") or dev.get("release_url"),
                    "tags": new_beta.get("tags") or ["Beta"],
                    "unconfirmed": False,
                    "summary": (new_beta.get("changelog_ko") or new_beta.get("changelog") or "")[:240],
                }
            )

    return changes


def build_alert_events(
    *,
    firmware_changes: list[dict[str, Any]],
    issues: list[dict[str, Any]],
    health_payload: dict[str, Any],
    notif_prefs: dict[str, Any],
    already_notified: set[str],
    is_initial_run: bool = False,
) -> list[dict[str, Any]]:
    """Build deduplicated alert events respecting user notification preferences."""
    if is_initial_run:
        return []

    events: list[dict[str, Any]] = []

    # 1. Firmware stable / beta
    for c in firmware_changes:
        kind = c.get("kind", "firmware_stable")
        if kind == "firmware_stable" and not notif_prefs.get("firmware_stable", True):
            continue
        if kind == "firmware_beta" and not notif_prefs.get("firmware_beta", True):
            continue
        key = c.get("event_key") or f"fw:{c.get('device_id')}:{c.get('new_version')}"
        if key in already_notified:
            continue
        events.append(c)

    # 2. High-importance & security issues
    threshold = int(notif_prefs.get("high_importance_threshold", 75))
    allow_sec = bool(notif_prefs.get("security_updates", True))
    allow_high = bool(notif_prefs.get("high_importance_issues", True))

    for iss in issues[:25]:
        ev_types = set(iss.get("event_types") or [])
        is_sec = bool(ev_types & {"security_vulnerability", "security_patch"})
        score = int(iss.get("importance_score", 0))
        if not ((is_sec and allow_sec) or (score >= threshold and allow_high)):
            continue
        key = f"issue:{iss['id']}:{iss.get('status', 'newly_detected')}"
        if key in already_notified:
            continue
        conf = str(iss.get("confidence_status", "unconfirmed"))
        unconfirmed = conf not in ("official", "evidence_supported", "independently_corroborated")
        title = iss.get("title_ko") or iss.get("title") or iss["id"]
        events.append(
            {
                "event_key": key,
                "kind": "security" if is_sec else "issue",
                "device_name": title[:80],
                "category": f"중요도 {score} · 등급 {iss.get('reliability_grade', 'U')}",
                "channel": "보안" if is_sec else "주요 이슈",
                "old_version": "",
                "new_version": "공식 확인" if not unconfirmed else "[미확인]",
                "url": iss.get("official_confirmation_url"),
                "tags": list(ev_types)[:4],
                "unconfirmed": unconfirmed,
                "summary": (iss.get("summary_ko") or iss.get("summary") or "")[:200],
            }
        )

    # 3. Repeated source failures
    fail_limit = int(notif_prefs.get("source_failure_alert_after", 3))
    for section in ("firmware_stable", "firmware_beta", "news_sources"):
        for entry in health_payload.get(section) or []:
            fails = int(entry.get("consecutive_failures") or 0)
            if entry.get("status") == "error" and fails >= fail_limit:
                key = f"health:{section}:{entry['id']}:{fails}"
                if key in already_notified:
                    continue
                events.append(
                    {
                        "event_key": key,
                        "kind": "source_failure",
                        "device_name": f"수집 오류: {entry.get('name', entry['id'])}",
                        "category": section,
                        "channel": "헬스 경고",
                        "old_version": "",
                        "new_version": f"연속 {fails}회 실패",
                        "url": None,
                        "tags": ["Health"],
                        "unconfirmed": False,
                        "summary": str(entry.get("error_message") or "")[:180],
                    }
                )

    return events


def send_notifications(changes: list[dict[str, Any]], dashboard_url: str = "") -> bool:
    """Send Discord and/or Telegram alerts if webhooks are configured and events exist."""
    if not changes:
        logger.info("No new alert events detected; skipping webhook notifications.")
        return False

    discord_url = os.environ.get("DISCORD_WEBHOOK_URL", "").strip()
    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

    if not discord_url and not (tg_token and tg_chat_id):
        logger.info(
            "Detected %d alert event(s), but no webhook secrets configured; skipping alerts.",
            len(changes),
        )
        return False

    sent = False
    with httpx.Client(timeout=15.0) as client:
        if discord_url:
            sent = _send_discord(client, discord_url, changes, dashboard_url) or sent
        if tg_token and tg_chat_id:
            sent = _send_telegram(client, tg_token, tg_chat_id, changes, dashboard_url) or sent
    return sent


def _send_discord(
    client: httpx.Client,
    webhook_url: str,
    changes: list[dict[str, Any]],
    dashboard_url: str,
) -> bool:
    fields = []
    for c in changes[:10]:
        prefix = "⚠️ [미확인] " if c.get("unconfirmed") else ""
        if c.get("old_version"):
            line1 = f"`{c['old_version']}` → **`{c['new_version']}`** ({c['channel']})"
        else:
            line1 = f"**{prefix}{c['new_version']}** ({c['channel']})"
        val_lines = [line1]
        if c.get("summary"):
            val_lines.append(str(c["summary"])[:180])
        if c.get("url"):
            val_lines.append(f"[원문/릴리즈 확인]({c['url']})")
        fields.append(
            {
                "name": f"{c['device_name']} ({c['category']})",
                "value": "\n".join(val_lines),
                "inline": False,
            }
        )

    embed: dict[str, Any] = {
        "title": f"📡 Gadget Radar 새 알림 {len(changes)}건",
        "color": 0x38BDF8,
        "fields": fields,
    }
    if dashboard_url:
        embed["url"] = dashboard_url

    try:
        resp = client.post(webhook_url, json={"embeds": [embed]})
        resp.raise_for_status()
        logger.info("Sent Discord webhook notification for %d event(s).", len(changes))
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("Failed to send Discord notification: %s", exc)
        return False


def _send_telegram(
    client: httpx.Client,
    token: str,
    chat_id: str,
    changes: list[dict[str, Any]],
    dashboard_url: str,
) -> bool:
    lines = [f"<b>📡 Gadget Radar 새 알림 {len(changes)}건</b>", ""]
    for c in changes[:15]:
        prefix = "⚠️ [미확인] " if c.get("unconfirmed") else ""
        if c.get("old_version"):
            detail = f"<code>{c['old_version']}</code> → <code>{c['new_version']}</code>"
        else:
            detail = f"{prefix}<code>{c['new_version']}</code>"
        lines.append(f"• <b>{c['device_name']}</b> [{c['channel']}]\n  {detail}")
        if c.get("url"):
            lines.append(f'  <a href="{c["url"]}">원문 링크</a>')

    if dashboard_url:
        lines.extend(["", f'<a href="{dashboard_url}">Gadget Radar 열기</a>'])

    api_url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        resp = client.post(
            api_url,
            json={
                "chat_id": chat_id,
                "text": "\n".join(lines),
                "parse_mode": "HTML",
                "disable_web_page_preview": True,
            },
        )
        resp.raise_for_status()
        logger.info("Sent Telegram notification for %d event(s).", len(changes))
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("Failed to send Telegram notification: %s", exc)
        return False
