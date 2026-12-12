"""Comprehensive v2.0 unit tests for Gadget Radar pipeline, intelligence, reliability, and health."""

from __future__ import annotations

from datetime import datetime, timezone
import httpx
import pytest

from scripts.adapters.news.base import SourceUnavailableError
from scripts.adapters.news.naver_blog import NaverBlogAdapter
from scripts.adapters.news.naver_cafe import NaverCafeAdapter
from scripts.adapters.news.official_html import OfficialAnnouncementAdapter
from scripts.classify import classify_article
from scripts.cluster import cluster_articles
from scripts.deduplicate import deduplicate_articles
from scripts.health import build_health_entry, summarize_health
from scripts.normalize import canonicalize_url, compare_versions
from scripts.notify import build_alert_events
from scripts.reliability import assess_article_reliability
from scripts.schema import (
    validate_all_configs,
    validate_scoring_config,
)
from scripts.scoring import score_article, score_issues


def _mock_client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_real_configs_pass_schema_validation():
    assert validate_all_configs() == []
    bad = validate_scoring_config(
        {"importance_weights": {"relevance": 0.5, "impact": 0.5, "freshness": 0.5, "corroboration": 0.0}}
    )
    assert any("sum to 1.0" in e for e in bad)


def test_canonical_url_and_version_ordering():
    u1 = canonicalize_url("https://www.example.com/news?id=42&utm_source=x&fbclid=abc")
    u2 = canonicalize_url("https://example.com/news/?id=42&ref=home")
    assert u1 == u2 == "https://example.com/news?id=42"

    assert compare_versions("27.2.0", "27.2.1") == -1
    assert compare_versions("27.2.1", "27.2.1") == 0
    assert compare_versions("27.3 beta 1", "27.3") == -1
    assert compare_versions("26.08-14.40.00", "26.07-14.23.00") == 1
    assert compare_versions("S948NKSS7BZL5", "S948NKSS7BZL6") is None


def test_official_security_adapters_mock():
    apple_html = """<html><body><table>
      <tr><th>Name</th><th>Available for</th><th>Release date</th></tr>
      <tr><td><a href="/en-us/149999">iOS 27.2.1</a></td><td>iPhone 16 Pro and later</td><td>10 Dec 2026</td></tr>
    </table></body></html>"""
    with _mock_client(lambda req: httpx.Response(200, text=apple_html)) as c:
        arts = OfficialAnnouncementAdapter(c).fetch(
            {"id": "apple-sec", "name": "Apple Security", "url": "https://support.apple.com/en-us/100100", "parser_mode": "apple_security"}
        )
    assert len(arts) == 1
    assert arts[0].source_type == "official"
    assert "iOS 27.2.1" in arts[0].title
    assert arts[0].published_at and arts[0].published_at.startswith("2026-12-10")

    asb_html = '<html><body><a href="/docs/security/bulletin/2026-12-01">December 2026</a></body></html>'
    with _mock_client(lambda req: httpx.Response(200, text=asb_html)) as c:
        arts = OfficialAnnouncementAdapter(c).fetch(
            {"id": "asb", "name": "Android Security", "url": "https://source.android.com/docs/security/bulletin", "parser_mode": "android_asb"}
        )
    assert len(arts) == 1
    assert "2026-12-01" in arts[0].url


def test_naver_blog_and_cafe_adapters_mock(monkeypatch):
    blog_rss = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>란즈크</title>
      <item>
        <title>갤럭시 Z 폴드8 힌지 내구성 루머 정리</title>
        <link>https://blog.naver.com/yeux1122/223344</link>
        <pubDate>Sat, 12 Dec 2026 09:00:00 +0900</pubDate>
        <description>공급망 소식에 따르면 폴드8 힌지 개선 예정</description>
      </item>
    </channel></rss>"""
    with _mock_client(lambda req: httpx.Response(200, text=blog_rss)) as c:
        arts = NaverBlogAdapter(c).fetch(
            {"id": "naver-blog-lanzuk", "name": "란즈크", "blog_id": "yeux1122", "url": "https://rss.blog.naver.com/yeux1122.xml"}
        )
    assert len(arts) == 1
    assert arts[0].source_type == "tipster"
    assert arts[0].language == "ko"

    # Naver Cafe without credentials -> explicit SourceUnavailableError (no bypass)
    monkeypatch.delenv("NAVER_CLIENT_ID", raising=False)
    monkeypatch.delenv("NAVER_CLIENT_SECRET", raising=False)
    with _mock_client(lambda req: httpx.Response(200, json={})) as c:
        with pytest.raises(SourceUnavailableError):
            NaverCafeAdapter(c).fetch({"id": "naver-cafe-asamo", "name": "아사모"})

    # Naver Cafe with official credentials -> parses public search response
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")
    cafe_resp = {
        "items": [
            {
                "title": "아이폰 16 프로 업데이트 후 배터리 발열 후기",
                "link": "https://cafe.naver.com/appleiphone/12345",
                "description": "<b>업데이트</b> 이후 발열이 살짝 있네요",
                "cafename": "아사모",
            }
        ]
    }
    with _mock_client(lambda req: httpx.Response(200, json=cafe_resp)) as c:
        arts = NaverCafeAdapter(c).fetch(
            {"id": "naver-cafe-asamo", "name": "아사모", "cafe_name": "아사모", "search_queries": ["아이폰 발열"]}
        )
    assert len(arts) == 1
    assert arts[0].source_type == "community"
    assert arts[0].published_at is None  # honest null when API lacks timestamp


def test_multilingual_classification_and_relevance_guard():
    devices = [
        {"id": "galaxy-z-fold-8", "name": "Galaxy Z Fold 8", "brand": "Samsung", "product_family": "Galaxy Z Fold", "aliases": ["폴드8", "Fold 8"]},
    ]
    topics = {
        "brands": [{"name": "Samsung", "aliases": ["samsung", "삼성"], "families": []}],
        "topics": [{"id": "foldable-hinge", "name": "Foldable Hinge", "terms": ["도장 벗겨짐", "힌지"]}],
    }
    cls = classify_article(
        "갤럭시 폴드8 도장 벗겨짐 사용자 제보",
        "커뮤니티에서 내구성 이슈 보고",
        devices_cfg=devices,
        custom_products=[],
        topics_cfg=topics,
        owned_ids={"galaxy-z-fold-8"},
        watched_ids=set(),
        watched_topic_ids={"foldable-hinge"},
    )
    assert "galaxy-z-fold-8" in cls["product_ids"]
    assert "known_defect" in cls["event_types"] or "user_issue" in cls["event_types"]
    assert cls["relevance_tier"] == "owned_product"

    # Generic word "update" alone must stay general IT news, NOT owned_product
    generic = classify_article(
        "Generic cloud software update released for enterprise",
        "Minor display tweak in browser",
        devices_cfg=devices,
        custom_products=[],
        topics_cfg=topics,
        owned_ids={"galaxy-z-fold-8"},
        watched_ids=set(),
        watched_topic_ids={"foldable-hinge"},
    )
    assert generic["relevance_tier"] == "general"
    assert generic["is_personalized"] is False


def test_reliability_policy_and_citation_non_inflation():
    # Official -> S / official
    off = assess_article_reliability(
        {"source_type": "official", "source_id": "apple-security-releases", "url": "https://support.apple.com/en-us/100100", "title": "iOS 27.2.1 security", "summary": ""}
    )
    assert off["reliability_grade"] == "S"
    assert off["confidence_status"] == "official"

    # Naver blog (란즈크) -> NEVER S/A
    blog = assess_article_reliability(
        {"source_type": "tipster", "source_id": "naver-blog-lanzuk", "url": "https://blog.naver.com/yeux1122/1", "title": "아이폰 18 프로 루머", "summary": "유출", "event_types": ["rumor"]}
    )
    assert blog["reliability_grade"] in ("C", "D")
    assert blog["confidence_status"] == "unconfirmed"

    # Naver cafe -> D / unconfirmed
    cafe = assess_article_reliability(
        {"source_type": "community", "source_id": "naver-cafe-asamo", "url": "https://cafe.naver.com/appleiphone/1", "title": "배터리 이슈", "summary": "", "event_types": ["user_issue"]}
    )
    assert cafe["reliability_grade"] == "D"
    assert cafe["confidence_status"] == "unconfirmed"

    # 3 articles all citing yeux1122/란즈크 -> 1 identified original source, NOT corroborated!
    a1 = {
        "id": "a1", "title": "iPhone 18 Pro camera sensor leak", "title_ko": "아이폰 18 프로 카메라 센서 유출",
        "summary": "yeux1122 report", "url": "https://blog.naver.com/yeux1122/1", "canonical_url": "https://blog.naver.com/yeux1122/1",
        "source_id": "naver-blog-lanzuk", "source_type": "tipster", "product_ids": ["iphone-18-pro"], "event_types": ["leak"],
        "published_at": "2026-12-12T08:00:00+00:00",
    }
    a2 = {
        "id": "a2", "title": "iPhone 18 Pro camera sensor leak according to yeux1122", "title_ko": "아이폰 18 프로 카메라 센서 유출 란즈크",
        "summary": "Citing yeux1122 Naver blog", "url": "https://macrumors.com/1", "canonical_url": "https://macrumors.com/1",
        "source_id": "macrumors", "source_type": "professional_media", "product_ids": ["iphone-18-pro"], "event_types": ["leak"],
        "published_at": "2026-12-12T09:00:00+00:00",
    }
    a3 = {
        "id": "a3", "title": "iPhone 18 Pro camera sensor leak rumor from Lanzuk", "title_ko": "아이폰 18 프로 카메라 센서 유출 루머",
        "summary": "Lanzuk claims", "url": "https://9to5mac.com/1", "canonical_url": "https://9to5mac.com/1",
        "source_id": "9to5mac", "source_type": "professional_media", "product_ids": ["iphone-18-pro"], "event_types": ["leak"],
        "published_at": "2026-12-12T10:00:00+00:00",
    }
    for a in (a1, a2, a3):
        a.update(assess_article_reliability(a))

    issues = cluster_articles([a1, a2, a3], cosine_threshold=0.25)
    assert len(issues) == 1
    assert issues[0]["article_count"] == 3
    assert issues[0]["unique_publisher_count"] == 3
    assert issues[0]["independent_source_count"] == 1  # NOT inflated to 3!
    assert issues[0]["reliability_grade"] == "C"
    assert issues[0]["confidence_status"] == "unconfirmed"


def test_cluster_separates_distinct_products_and_cves():
    now = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)
    a1 = {
        "id": "c1", "title": "Critical security vulnerability CVE-2026-1111 patched",
        "summary": "CVE-2026-1111", "url": "https://a.com/1", "canonical_url": "https://a.com/1",
        "source_id": "s1", "source_type": "official", "product_ids": ["iphone-16-pro"],
        "event_types": ["security_vulnerability"], "reliability_grade": "S", "confidence_status": "official",
        "official_confirmation": True, "published_at": now.isoformat(),
    }
    a2 = {
        "id": "c2", "title": "Critical security vulnerability CVE-2026-2222 patched",
        "summary": "CVE-2026-2222", "url": "https://a.com/2", "canonical_url": "https://a.com/2",
        "source_id": "s2", "source_type": "official", "product_ids": ["iphone-16-pro"],
        "event_types": ["security_vulnerability"], "reliability_grade": "S", "confidence_status": "official",
        "official_confirmation": True, "published_at": now.isoformat(),
    }
    issues = cluster_articles([a1, a2])
    assert len(issues) == 2


def test_dedup_scoring_health_and_alert_dedup():
    deduped, removed = deduplicate_articles([
        {"id": "1", "title": "Hello", "url": "https://a.com/p?id=1&utm_source=x", "source_id": "s1"},
        {"id": "2", "title": "Hello", "url": "https://a.com/p?id=1", "source_id": "s1"},
    ])
    assert len(deduped) == 1 and removed == 1

    now = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)
    art = {
        "id": "x1", "product_ids": ["galaxy-s26-ultra"], "title_match_products": ["galaxy-s26-ultra"],
        "topic_ids": [], "event_types": ["known_defect"], "relevance_tier": "owned_product",
        "reliability_grade": "D", "confidence_status": "unconfirmed", "official_confirmation": False,
        "independent_source_count": 1, "published_at": None,
    }
    sc = score_article(
        art,
        weights={"relevance": 0.40, "impact": 0.30, "freshness": 0.15, "corroboration": 0.15},
        owned_ids={"galaxy-s26-ultra"},
        watched_ids=set(),
        watched_topic_ids=set(),
        now=now,
    )
    # High importance even though D/unconfirmed (owned defect early signal)
    assert sc["importance_score"] >= 75
    assert sc["score_breakdown"]["freshness"] == 50  # unknown date neutral

    # Independent stable vs beta health
    sh = build_health_entry(entity_id="d1", name="Dev", category="firmware_stable", status="healthy", now=now)
    bh = build_health_entry(entity_id="d1-beta", name="Dev Beta", category="firmware_beta", status="error", now=now, error_message="timeout")
    summary = summarize_health([sh], [bh], [], {"status": "healthy"}, now, 500)
    assert summary["pipeline"]["status"] == "degraded"
    assert summary["firmware_stable"][0]["status"] == "healthy"
    assert summary["firmware_beta"][0]["status"] == "error"

    # Notification deduplication
    issues = [{"id": "iss-1", "title_ko": "심각한 보안 이슈", "event_types": ["security_vulnerability"], "importance_score": 90, "reliability_grade": "D", "confidence_status": "unconfirmed", "status": "newly_detected"}]
    evs1 = build_alert_events(firmware_changes=[], issues=issues, health_payload=summary, notif_prefs={"security_updates": True}, already_notified=set(), is_initial_run=False)
    assert len(evs1) == 1 and evs1[0]["unconfirmed"] is True
    evs2 = build_alert_events(firmware_changes=[], issues=issues, health_payload=summary, notif_prefs={"security_updates": True}, already_notified={evs1[0]["event_key"]}, is_initial_run=False)
    assert evs2 == []
