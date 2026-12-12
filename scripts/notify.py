"""Discord & Telegram webhook notifications for newly detected firmware releases."""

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
        if (
            new_ver
            and old_ver
            and new_ver != old_ver
            and (dev.get("health") or {}).get("status") == "ok"
        ):
            changes.append(
                {
                    "device_id": dev_id,
                    "device_name": dev.get("name", dev_id),
                    "category": dev.get("category", ""),
                    "channel": "Beta" if dev.get("is_prerelease") else "Stable",
                    "old_version": old_ver,
                    "new_version": new_ver,
                    "url": dev.get("release_url"),
                    "tags": dev.get("tags") or [],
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
                    "device_id": dev_id,
                    "device_name": dev.get("name", dev_id),
                    "category": dev.get("category", ""),
                    "channel": "Beta",
                    "old_version": old_beta_ver,
                    "new_version": new_beta_ver,
                    "url": new_beta.get("url") or dev.get("release_url"),
                    "tags": new_beta.get("tags") or ["Beta"],
                    "summary": (new_beta.get("changelog_ko") or new_beta.get("changelog") or "")[:240],
                }
            )

    return changes


def send_notifications(changes: list[dict[str, Any]], dashboard_url: str = "") -> None:
    """Send Discord and/or Telegram alerts if webhooks are configured and updates exist."""
    if not changes:
        logger.info("No new firmware versions detected; skipping webhook notifications.")
        return

    discord_url = os.environ.get("DISCORD_WEBHOOK_URL", "").strip()
    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

    if not discord_url and not (tg_token and tg_chat_id):
        logger.info(
            "Detected %d firmware update(s), but no webhook secrets configured; skipping alerts.",
            len(changes),
        )
        return

    with httpx.Client(timeout=15.0) as client:
        if discord_url:
            _send_discord(client, discord_url, changes, dashboard_url)
        if tg_token and tg_chat_id:
            _send_telegram(client, tg_token, tg_chat_id, changes, dashboard_url)


def _send_discord(
    client: httpx.Client,
    webhook_url: str,
    changes: list[dict[str, Any]],
    dashboard_url: str,
) -> None:
    fields = []
    for c in changes[:10]:
        channel_badge = "🧪 Beta" if c["channel"] == "Beta" else "🚀 Stable"
        tags = " ".join(f"`{t}`" for t in c.get("tags") or [])
        val_lines = [
            f"`{c['old_version']}` → **`{c['new_version']}`** ({channel_badge})",
        ]
        if tags:
            val_lines.append(tags)
        if c.get("url"):
            val_lines.append(f"[릴리즈 확인]({c['url']})")
        fields.append(
            {
                "name": f"{c['device_name']} ({c['category']})",
                "value": "\n".join(val_lines),
                "inline": False,
            }
        )

    embed: dict[str, Any] = {
        "title": f"📡 새 펌웨어 업데이트 {len(changes)}건 감지",
        "color": 0x38BDF8,
        "fields": fields,
    }
    if dashboard_url:
        embed["url"] = dashboard_url

    try:
        resp = client.post(webhook_url, json={"embeds": [embed]})
        resp.raise_for_status()
        logger.info("Sent Discord webhook notification for %d update(s).", len(changes))
    except Exception as exc:  # noqa: BLE001
        logger.error("Failed to send Discord notification: %s", exc)


def _send_telegram(
    client: httpx.Client,
    token: str,
    chat_id: str,
    changes: list[dict[str, Any]],
    dashboard_url: str,
) -> None:
    lines = [f"<b>📡 새 펌웨어 업데이트 {len(changes)}건 감지</b>", ""]
    for c in changes[:15]:
        badge = "🧪 Beta" if c["channel"] == "Beta" else "🚀 Stable"
        lines.append(
            f"• <b>{c['device_name']}</b> [{badge}]\n"
            f"  <code>{c['old_version']}</code> → <code>{c['new_version']}</code>"
        )
        if c.get("url"):
            lines.append(f"  <a href=\"{c['url']}\">릴리즈 링크</a>")

    if dashboard_url:
        lines.extend(["", f"<a href=\"{dashboard_url}\">대시보드 열기</a>"])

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
        logger.info("Sent Telegram notification for %d update(s).", len(changes))
    except Exception as exc:  # noqa: BLE001
        logger.error("Failed to send Telegram notification: %s", exc)
