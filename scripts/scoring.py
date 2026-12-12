"""Personalized Importance Scoring (Spec Section 10: 40% Relevance, 30% Impact, 15% Freshness, 15% Corroboration)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

EVENT_IMPACT_SCORES: dict[str, int] = {
    "security_vulnerability": 96,
    "known_defect": 90,
    "security_patch": 86,
    "official_response": 82,
    "user_issue": 76,
    "firmware_stable": 74,
    "product_announcement": 72,
    "product_release": 70,
    "firmware_beta": 66,
    "hardware_specification": 60,
    "leak": 56,
    "rumor": 52,
    "benchmark": 50,
    "review": 48,
    "technology_trend": 42,
}


def compute_relevance_score(
    article: dict[str, Any],
    owned_ids: set[str],
    watched_ids: set[str],
    watched_topic_ids: set[str],
) -> int:
    prods = set(article.get("product_ids") or [])
    title_prods = set(article.get("title_match_products") or [])
    topics = set(article.get("topic_ids") or [])
    tier = str(article.get("relevance_tier") or "general")

    if prods & owned_ids:
        return 100 if (title_prods & owned_ids) else 90
    if prods & watched_ids:
        return 85 if (title_prods & watched_ids) else 76
    if tier == "product_family":
        return 66
    if topics & watched_topic_ids:
        return 62
    return 28


def compute_impact_score(article: dict[str, Any]) -> int:
    events = article.get("event_types") or []
    if not events:
        return 40
    return max(EVENT_IMPACT_SCORES.get(str(e), 40) for e in events)


def compute_freshness_score(published_at: str | None, now: datetime) -> int:
    """Compute recency score (0-100) from actual publication time; neutral 50 if unknown."""
    if not published_at:
        return 50
    try:
        dt = datetime.fromisoformat(published_at.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        age_hours = max((now - dt).total_seconds() / 3600.0, 0.0)
    except ValueError:
        return 50

    if age_hours <= 6:
        return 100
    if age_hours <= 24:
        return 90
    if age_hours <= 48:
        return 78
    if age_hours <= 72:
        return 66
    if age_hours <= 168:  # 7 days
        return 52
    if age_hours <= 336:  # 14 days
        return 35
    return 20


def compute_corroboration_score(article: dict[str, Any]) -> int:
    if article.get("official_confirmation"):
        return 100
    indep = int(article.get("independent_source_count") or 1)
    grade = str(article.get("reliability_grade") or "U")
    if indep >= 3:
        return 90
    if indep == 2:
        return 75
    if grade == "A":
        return 72
    if grade == "B":
        return 55
    if grade == "C":
        return 35
    if grade == "D":
        return 22
    return 15


def score_article(
    article: dict[str, Any],
    *,
    weights: dict[str, float],
    owned_ids: set[str],
    watched_ids: set[str],
    watched_topic_ids: set[str],
    now: datetime,
) -> dict[str, Any]:
    rel = compute_relevance_score(article, owned_ids, watched_ids, watched_topic_ids)
    imp = compute_impact_score(article)
    fresh = compute_freshness_score(article.get("published_at"), now)
    corr = compute_corroboration_score(article)

    w_rel = float(weights.get("relevance", 0.40))
    w_imp = float(weights.get("impact", 0.30))
    w_fresh = float(weights.get("freshness", 0.15))
    w_corr = float(weights.get("corroboration", 0.15))

    total = round(w_rel * rel + w_imp * imp + w_fresh * fresh + w_corr * corr)
    total = max(0, min(100, total))

    return {
        "importance_score": total,
        "score_breakdown": {
            "relevance": rel,
            "impact": imp,
            "freshness": fresh,
            "corroboration": corr,
        },
    }


def score_issues(issues: list[dict[str, Any]], articles_by_id: dict[str, dict[str, Any]]) -> None:
    """Assign each issue its max member article importance score and sort descending."""
    for iss in issues:
        member_scores = [
            int(articles_by_id[aid].get("importance_score", 0))
            for aid in (iss.get("article_ids") or [])
            if aid in articles_by_id
        ]
        iss["importance_score"] = max(member_scores) if member_scores else 0

    issues.sort(
        key=lambda i: (
            int(i.get("importance_score", 0)),
            i.get("last_seen_at") or "",
        ),
        reverse=True,
    )
