"""Unit tests for Gadget Firmware Radar collector modules."""

from __future__ import annotations

import json
import httpx
import pytest

from scripts.adapters.github import GitHubReleaseAdapter
from scripts.adapters.html_parser import HtmlRegexAdapter
from scripts.adapters.rss import RssAdapter
from scripts.notify import detect_new_releases
from scripts.tagging import detect_tags, is_beta_version
from scripts.translate import is_mostly_korean, seed_cache_from_existing


def _mock_client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_detect_tags_multilingual_and_beta():
    tags = detect_tags(
        version="2.1.0-beta.1",
        title="Beta release",
        changelog="Security patch for CVE-2026-1234 and crash fix plus new OLED support",
        is_prerelease=True,
    )
    assert tags == ["Beta", "Security", "Fix", "New Feature"]
    assert is_beta_version("iOS 19.3 beta 2") is True
    assert is_beta_version("18.3.1") is False

    ko_tags = detect_tags(version="23.6.0", changelog="시스템의 안정성 및 동작 향상, 보안 취약점 수정")
    assert "Security" in ko_tags
    assert "Fix" in ko_tags


def test_korean_detection_and_cache_seeding():
    assert is_mostly_korean("시스템의 안정성 및 동작 향상") is True
    assert is_mostly_korean("Apple releases iOS 19.3 beta 2 for developers") is False

    cache = seed_cache_from_existing(
        {"devices": [{"changelog": "Bug fixes", "changelog_ko": "버그 수정"}]},
        {"items": [{"title": "Galaxy S26 Ultra update", "title_ko": "갤럭시 S26 울트라 업데이트"}]},
    )
    assert len(cache) == 2


def test_github_adapter_includes_prerelease():
    payload = [
        {
            "tag_name": "v1.4.0-rc1",
            "name": "v1.4.0 RC1",
            "prerelease": True,
            "draft": False,
            "published_at": "2026-12-10T01:00:00Z",
            "html_url": "https://github.com/org/repo/releases/tag/v1.4.0-rc1",
            "body": "Fix BLE crash and add new sensor support",
        },
        {
            "tag_name": "v1.3.0",
            "name": "v1.3.0",
            "prerelease": False,
            "draft": False,
            "published_at": "2026-11-20T01:00:00Z",
            "html_url": "https://github.com/org/repo/releases/tag/v1.3.0",
            "body": "Security update",
        },
    ]

    with _mock_client(lambda req: httpx.Response(200, json=payload)) as client:
        res = GitHubReleaseAdapter(client).fetch(
            {"source": "org/repo", "include_prerelease": True}
        )

    assert res.latest.version == "v1.4.0-rc1"
    assert res.latest.is_prerelease is True
    assert "Beta" in res.latest.tags
    assert "Fix" in res.latest.tags
    assert len(res.history) == 1
    assert res.history[0].version == "v1.3.0"


def test_rss_adapter_beta_filter():
    rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Apple Releases</title>
      <item>
        <title>iPadOS 19.3 beta 2 (23D5100a)</title>
        <link>https://developer.apple.com/news/releases/?id=1</link>
        <pubDate>Thu, 10 Dec 2026 18:00:00 GMT</pubDate>
        <description>iPadOS beta</description>
      </item>
      <item>
        <title>iOS 19.3 beta 2 (23D5100a)</title>
        <link>https://developer.apple.com/news/releases/?id=2</link>
        <pubDate>Thu, 10 Dec 2026 18:00:00 GMT</pubDate>
        <description>New features and security fixes for iOS.</description>
      </item>
    </channel></rss>
    """
    with _mock_client(lambda req: httpx.Response(200, text=rss_xml)) as client:
        res = RssAdapter(client).fetch(
            {
                "source": "https://developer.apple.com/news/releases/rss/releases.rss",
                "filter_keywords": ["iOS"],
                "exclude_keywords": ["iPadOS"],
                "version_pattern": r"iOS\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?(?:\s+(?:beta|RC)\s*[0-9]*)?)",
            }
        )

    assert res.latest.version == "19.3 beta 2"
    assert res.latest.is_prerelease is True
    assert "Beta" in res.latest.tags


def test_html_adapter_json_ipsw_and_samsung_and_nintendo():
    # 1. IPSW JSON
    ipsw_json = {
        "firmwares": [
            {"version": "19.1", "buildid": "23B85", "releasedate": "2026-10-20T17:00:00Z", "signed": False, "url": "https://a"},
            {"version": "19.2", "buildid": "23C55", "releasedate": "2026-12-09T18:00:00Z", "signed": True, "url": "https://b"},
        ]
    }
    with _mock_client(lambda req: httpx.Response(200, json=ipsw_json)) as client:
        res = HtmlRegexAdapter(client).fetch(
            {
                "source": "https://api.ipsw.me/v4/device/iPhone17,1?type=ipsw",
                "response_format": "json",
                "items_path": "firmwares",
                "signed_only": True,
            }
        )
    assert res.latest.version == "19.2"
    assert res.latest.build == "23C55"

    # 2. Samsung FOTA XML + doc.html
    def samsung_handler(req: httpx.Request) -> httpx.Response:
        if "version.xml" in str(req.url):
            xml = "<versioninfo><firmware><version><latest o='16'>S948NKSU2BZK1/S948NOKR2BZK1/S948NKSU2BZK1</latest></version></firmware></versioninfo>"
            return httpx.Response(200, text=xml)
        doc_html = """<html><body>
        빌드 번호 : S948NKSU2BZK1
        안드로이드 버전 : 16
        릴리즈 일자 : 2026-12-05
        보안 패치 레벨 : 2026-12-01
        단말 동작 관련 안정화 코드가 적용되었습니다.
        </body></html>"""
        return httpx.Response(200, text=doc_html)

    with _mock_client(samsung_handler) as client:
        res = HtmlRegexAdapter(client).fetch(
            {
                "source": "https://fota-cloud-dn.ospserver.net/firmware/KOO/SM-S948N/version.xml",
                "changelog_url": "https://doc.samsungmobile.com/SM-S948N/KOO/doc.html",
                "response_format": "samsung_fota",
            }
        )
    assert res.latest.version == "S948NKSU2BZK1"
    assert "2026-12-05" in (res.latest.published_at or "")

    # 3. Nintendo Switch Korean HTML
    switch_html = """<html><body>
      <h2>Ver. 23.6.0 (2026년 12월 10일 배포)</h2>
      <p>시스템의 안정성 및 동작 향상을 위한 개선이 이루어졌습니다.</p>
      <h2>Ver. 23.5.0 (2026년 11월 1일 배포)</h2>
      <p>일부 오류를 수정했습니다.</p>
    </body></html>"""
    with _mock_client(lambda req: httpx.Response(200, text=switch_html)) as client:
        res = HtmlRegexAdapter(client).fetch(
            {
                "source": "https://support.nintendo.com/kr/switch/system_update/index.html",
                "response_format": "html",
                "css_selector": "body",
                "pattern": r"(?:Ver\.?\s*|버전\s*)([0-9]+\.[0-9]+\.[0-9]+)",
            }
        )
    assert res.latest.version == "23.6.0"
    assert len(res.history) == 1
    assert res.history[0].version == "23.5.0"


def test_detect_new_releases_diffing():
    # First run -> no spam
    assert detect_new_releases(None, [{"id": "a", "latest_version": "1.0"}]) == []

    prev = {
        "devices": [
            {
                "id": "iphone-16-pro",
                "name": "iPhone 16 Pro",
                "latest_version": "19.1",
                "beta": {"version": "19.2 beta 1"},
            }
        ]
    }
    curr = [
        {
            "id": "iphone-16-pro",
            "name": "iPhone 16 Pro",
            "category": "Mobile",
            "latest_version": "19.2",
            "health": {"status": "ok"},
            "beta": {"version": "19.2 beta 2", "tags": ["Beta"]},
        }
    ]
    changes = detect_new_releases(prev, curr)
    assert len(changes) == 2
    assert {c["channel"] for c in changes} == {"Stable", "Beta"}
