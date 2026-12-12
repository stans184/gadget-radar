"""Rule-based Issue Clustering (TF-IDF Cosine Similarity + Product/Event/Time Window) & Citation Tracking."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import hashlib
import math
import re
from typing import Any

from scripts.normalize import extract_cves, normalize_text

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "has", "have",
    "will", "new", "its", "into", "over", "about", "after", "more", "now", "your", "out",
    "how", "what", "why", "all", "can", "may", "but", "not", "you", "our", "says", "said",
    "report", "reports", "news", "update", "updates", "있어", "관련", "대한", "위해", "통해",
    "최근", "오늘", "이번", "공개", "출시", "예정", "가능성",
}

TOKEN_RE = re.compile(r"[a-z0-9]{2,}|[가-힣]{2,}|[ぁ-んァ-ン一-龥]{2,}")


def _tokenize(article: dict[str, Any]) -> list[str]:
    text = f"{article.get('title') or ''} {article.get('title_ko') or ''}"
    norm = normalize_text(text)
    tokens = [t for t in TOKEN_RE.findall(norm) if t not in STOPWORDS]
    # Add product & event tags as boosted domain tokens
    for pid in article.get("product_ids") or []:
        tokens.append(f"prod:{pid}")
    return tokens


def _parse_dt(iso: str | None) -> datetime | None:
    if not iso:
        return None
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _cosine_similarity(vec_a: dict[str, float], vec_b: dict[str, float]) -> float:
    if not vec_a or not vec_b:
        return 0.0
    common = set(vec_a.keys()) & set(vec_b.keys())
    if not common:
        return 0.0
    dot = sum(vec_a[k] * vec_b[k] for k in common)
    mag_a = math.sqrt(sum(v * v for v in vec_a.values()))
    mag_b = math.sqrt(sum(v * v for v in vec_b.values()))
    if mag_a == 0.0 or mag_b == 0.0:
        return 0.0
    return dot / (mag_a * mag_b)


def _compatible_cluster(a: dict[str, Any], b: dict[str, Any], max_days: int) -> bool:
    """Prevent merging distinct product models, distinct CVEs, or temporally distant events."""
    # 1. Distinct CVE guard
    cves_a = set(extract_cves(f"{a.get('title', '')} {a.get('summary', '')}"))
    cves_b = set(extract_cves(f"{b.get('title', '')} {b.get('summary', '')}"))
    if cves_a and cves_b and cves_a.isdisjoint(cves_b):
        return False

    # 2. Distinct product model guard
    prods_a = set(a.get("product_ids") or [])
    prods_b = set(b.get("product_ids") or [])
    if prods_a and prods_b and prods_a.isdisjoint(prods_b):
        return False

    # 3. Time window guard
    dt_a = _parse_dt(a.get("published_at") or a.get("collected_at"))
    dt_b = _parse_dt(b.get("published_at") or b.get("collected_at"))
    if dt_a and dt_b and abs((dt_a - dt_b).total_seconds()) > max_days * 86400:
        return False

    return True


def cluster_articles(
    articles: list[dict[str, Any]],
    *,
    cosine_threshold: float = 0.32,
    time_window_days: int = 7,
    min_overlap_tokens: int = 2,
) -> list[dict[str, Any]]:
    """Group related articles into Issue Clusters and update corroboration metadata on each article."""
    if not articles:
        return []

    # Build TF-IDF vectors across corpus
    tokenized = [_tokenize(a) for a in articles]
    n_docs = len(articles)
    df: Counter[str] = Counter()
    for toks in tokenized:
        for tok in set(toks):
            df[tok] += 1

    tfidf_vecs: list[dict[str, float]] = []
    for toks in tokenized:
        tf = Counter(toks)
        vec: dict[str, float] = {}
        for tok, count in tf.items():
            idf = math.log((n_docs + 1) / (df[tok] + 1)) + 1.0
            vec[tok] = (1.0 + math.log(count)) * idf
        tfidf_vecs.append(vec)

    # Greedy clustering anchored on newest/highest-signal articles
    clusters_indices: list[list[int]] = []
    for idx in range(n_docs):
        best_cluster = -1
        best_sim = 0.0
        tok_set = {t for t in tokenized[idx] if not t.startswith("prod:")}

        for c_idx, member_indices in enumerate(clusters_indices):
            rep_idx = member_indices[0]
            if not _compatible_cluster(articles[idx], articles[rep_idx], time_window_days):
                continue
            rep_tok_set = {t for t in tokenized[rep_idx] if not t.startswith("prod:")}
            if len(tok_set & rep_tok_set) < min_overlap_tokens:
                continue
            sim = _cosine_similarity(tfidf_vecs[idx], tfidf_vecs[rep_idx])
            if sim >= cosine_threshold and sim > best_sim:
                best_sim = sim
                best_cluster = c_idx

        if best_cluster >= 0:
            clusters_indices[best_cluster].append(idx)
        else:
            clusters_indices.append([idx])

    grade_rank = {"S": 5, "A": 4, "B": 3, "C": 2, "D": 1, "U": 0}
    issues: list[dict[str, Any]] = []

    for members in clusters_indices:
        member_articles = [articles[i] for i in members]
        # Representative article: highest reliability, then newest
        member_articles.sort(
            key=lambda a: (
                grade_rank.get(str(a.get("reliability_grade", "U")), 0),
                a.get("published_at") or "",
            ),
            reverse=True,
        )
        rep = member_articles[0]

        publishers = {str(a.get("source_id") or "") for a in member_articles if a.get("source_id")}
        # Track identified original sources separately so citing 1 blog 3x = 1 origin!
        origin_keys = {
            str(a.get("original_source_key") or a.get("source_id") or "")
            for a in member_articles
            if a.get("original_source_key") or a.get("source_id")
        }
        independent_origins = {
            k for k in origin_keys if not k.startswith("rumor:")
        }
        independent_count = len(independent_origins) if independent_origins else (1 if origin_keys else 0)

        has_official = any(a.get("official_confirmation") for a in member_articles)
        official_url = next(
            (a.get("url") for a in member_articles if a.get("official_confirmation")),
            None,
        )

        # Determine Issue Reliability & Lifecycle Status
        best_grade = str(rep.get("reliability_grade", "U"))
        if has_official:
            issue_grade = "S"
            issue_confidence = "official"
            issue_status = "officially_confirmed"
        elif independent_count >= 2 and any(
            a.get("source_type") in ("official", "certification", "technical_evidence", "professional_media")
            for a in member_articles
        ):
            # Upgrade B/C to B only when genuinely independent origins exist (not same-origin citations)
            issue_grade = "A" if best_grade == "A" else "B"
            issue_confidence = "independently_corroborated"
            issue_status = "corroborated"
        else:
            issue_grade = best_grade
            issue_confidence = str(rep.get("confidence_status", "unconfirmed"))
            issue_status = "monitoring" if len(member_articles) >= 2 else "newly_detected"

        # Stable Issue ID from representative canonical key + products
        seed = f"{rep.get('canonical_url') or rep.get('id')}:{'-'.join(sorted(rep.get('product_ids') or []))}"
        issue_id = f"iss-{hashlib.sha256(seed.encode('utf-8')).hexdigest()[:10]}"

        product_ids = sorted({pid for a in member_articles for pid in (a.get("product_ids") or [])})
        topic_ids = sorted({tid for a in member_articles for tid in (a.get("topic_ids") or [])})
        event_types = sorted({ev for a in member_articles for ev in (a.get("event_types") or [])})

        timestamps = [
            ts for a in member_articles for ts in (a.get("published_at"), a.get("collected_at")) if ts
        ]
        first_seen = min(timestamps) if timestamps else None
        last_seen = max(timestamps) if timestamps else None

        # Write cluster & corroboration counts back onto every member article
        for a in member_articles:
            a["cluster_id"] = issue_id
            a["related_article_count"] = len(member_articles)
            a["independent_source_count"] = independent_count
            if has_official and not a.get("official_confirmation"):
                a["official_confirmation"] = True
                a["confidence_status"] = "official"

        # Only surface multi-article clusters OR personalized/high-signal singletons as Issues
        is_issue_worthy = (
            len(member_articles) >= 2
            or bool(product_ids)
            or bool(set(event_types) & {"security_vulnerability", "security_patch", "known_defect", "user_issue", "product_announcement", "rumor", "leak"})
        )
        if not is_issue_worthy:
            continue

        issues.append(
            {
                "id": issue_id,
                "title": rep.get("title") or "",
                "title_ko": rep.get("title_ko"),
                "summary": rep.get("summary") or "",
                "summary_ko": rep.get("summary_ko"),
                "product_ids": product_ids,
                "topic_ids": topic_ids,
                "event_types": event_types,
                "article_ids": [a["id"] for a in member_articles],
                "article_count": len(member_articles),
                "unique_publisher_count": len(publishers),
                "identified_original_source_count": len(origin_keys),
                "independent_source_count": independent_count,
                "first_seen_at": first_seen,
                "last_seen_at": last_seen,
                "reliability_grade": issue_grade,
                "confidence_status": issue_confidence,
                "importance_score": 0,  # filled after article scoring
                "status": issue_status,
                "official_confirmation_url": official_url,
            }
        )

    return issues
