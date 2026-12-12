"""Information Reliability Framework (Spec Section 9): Source Reliability vs Claim Confidence."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

OFFICIAL_DOMAINS = (
    "apple.com",
    "samsung.com",
    "samsungmobile.com",
    "nintendo.co.kr",
    "nintendo.com",
    "playstation.com",
    "sony.com",
    "sony.co.kr",
    "source.android.com",
    "garmin.com",
)

RUMOR_CITATION_PATTERNS = [
    r"\baccording to\b",
    r"\breportedly\b",
    r"\brumor(?:ed|s)?\b",
    r"\bleak(?:ed|s|er)?\b",
    r"\btipster\b",
    r"\bclaimed\b",
    r"\bweibo\b",
    r"\bnaver\s*blog\b",
    r"\byeux1122\b",
    r"\blanzuk\b",
    r"란즈크",
    r"루머",
    r"유출",
    r"주장",
    r"전해졌",
    r"알려졌",
    r"消息称",
    r"リーク",
]

EVIDENCE_PATTERNS = [
    r"\bgeekbench\b",
    r"\bfcc\b",
    r"\b3c\b",
    r"\bkc\s*인증\b",
    r"\bcve-\d{4}-\d+\b",
    r"\bteardown\b",
    r"\bbenchmark\b",
    r"\bfirmware\s*code\b",
    r"인증\s*통과",
    r"분해",
]

NAMED_ORIGINAL_SOURCES: list[tuple[str, str]] = [
    (r"\byeux1122\b|\blanzuk\b|란즈크", "naver-blog-lanzuk"),
    (r"\bice\s*universe\b", "tipster-ice-universe"),
    (r"\bmark\s*gurman\b|\bbloomberg\b", "media-bloomberg-gurman"),
    (r"\bming[- ]?chi\s*kuo\b|궈밍치", "analyst-ming-chi-kuo"),
    (r"\bdigital\s*chat\s*station\b|数码闲聊站", "tipster-digital-chat-station"),
    (r"\bross\s*young\b", "analyst-ross-young"),
    (r"\bthe\s*elec\b|디일렉", "media-the-elec"),
]


def detect_cited_origin(text: str) -> str | None:
    """Detect whether an article cites a known upstream tipster/analyst/blog."""
    for pat, origin_key in NAMED_ORIGINAL_SOURCES:
        if re.search(pat, text, re.IGNORECASE):
            return origin_key
    return None


def is_official_url(url: str) -> bool:
    try:
        host = urlparse(url).netloc.lower()
        return any(host == d or host.endswith(f".{d}") for d in OFFICIAL_DOMAINS)
    except Exception:  # noqa: BLE001
        return False


def assess_article_reliability(article: dict[str, Any]) -> dict[str, Any]:
    """Assess Reliability Grade (S/A/B/C/D/U) and Claim Confidence independently of preference."""
    source_type = str(article.get("source_type") or "professional_media")
    source_id = str(article.get("source_id") or "")
    url = str(article.get("url") or "")
    text = f"{article.get('title') or ''}\n{article.get('summary') or ''}"
    events = set(article.get("event_types") or [])

    has_rumor_signal = bool(events & {"rumor", "leak"}) or any(
        re.search(p, text, re.IGNORECASE) for p in RUMOR_CITATION_PATTERNS
    )
    has_direct_evidence = bool(events & {"benchmark"}) or any(
        re.search(p, text, re.IGNORECASE) for p in EVIDENCE_PATTERNS
    )
    cited_origin = detect_cited_origin(text)

    # 1. Official manufacturer documentation / bulletins
    if source_type == "official" or (source_type == "manual" and is_official_url(url)):
        return {
            "reliability_grade": "S",
            "confidence_status": "official",
            "reliability_reason": "제조사 공식 문서·보안 공지 또는 공식 뉴스룸 발표",
            "evidence_type": "official_statement",
            "original_source_key": source_id or "official",
            "original_source_url": url,
            "official_confirmation": True,
        }

    # 2. Certification / Technical evidence
    if source_type == "certification":
        return {
            "reliability_grade": "A",
            "confidence_status": "evidence_supported",
            "reliability_reason": "공식 인증·규제기관 등록 자료 기반",
            "evidence_type": "certification_filing",
            "original_source_key": source_id,
            "original_source_url": url,
            "official_confirmation": False,
        }

    # 3. Naver Blogs & Tipsters (NEVER auto-promoted to S/A)
    if source_type == "tipster":
        if has_direct_evidence and not has_rumor_signal:
            grade = "C"
            reason = "비공식 IT 블로거·팁스터 출처 (기술/벤치마크 자료 언급 포함, 공식 미확인)"
        else:
            grade = "C" if "lanzuk" in source_id else "D"
            reason = "비공식 블로그·팁스터 조기 신호 출처 (단독 주장·공식 미확인)"
        return {
            "reliability_grade": grade,
            "confidence_status": "unconfirmed",
            "reliability_reason": reason,
            "evidence_type": "tipster_claim",
            "original_source_key": cited_origin or source_id,
            "original_source_url": None if cited_origin else url,
            "official_confirmation": False,
        }

    # 4. Naver Cafes & User Communities (Early Signal only — D grade)
    if source_type == "community":
        return {
            "reliability_grade": "D",
            "confidence_status": "unconfirmed",
            "reliability_reason": "사용자 커뮤니티 게시글 기반 조기 제보 (제품 전반 결함으로 단정 불가, 공식 미확인)",
            "evidence_type": "community_report",
            "original_source_key": cited_origin or f"community:{source_id}",
            "original_source_url": url,
            "official_confirmation": False,
        }

    # 5. Professional IT Media (distinguish original reporting vs rumor citation)
    if source_type == "professional_media":
        if has_rumor_signal or cited_origin:
            reason = (
                f"IT 전문 매체의 비공식 루머·외부 출처({cited_origin}) 인용 보도 (원출처 수준 적용)"
                if cited_origin
                else "IT 전문 매체의 비공식 루머/유출 보도 (공식 미확인)"
            )
            return {
                "reliability_grade": "C",
                "confidence_status": "unconfirmed",
                "reliability_reason": reason,
                "evidence_type": "secondary_citation",
                "original_source_key": cited_origin or f"rumor:{source_id}",
                "original_source_url": None,
                "official_confirmation": False,
            }
        if has_direct_evidence:
            return {
                "reliability_grade": "A",
                "confidence_status": "evidence_supported",
                "reliability_reason": "IT 전문 매체의 직접 테스트·벤치마크·인증 근거 포함 보도",
                "evidence_type": "technical_evidence",
                "original_source_key": source_id,
                "original_source_url": url,
                "official_confirmation": False,
            }
        return {
            "reliability_grade": "B",
            "confidence_status": "unconfirmed",
            "reliability_reason": "IT 전문 매체 보도 (단독 기사 기준, 제조사 공식 확인 전)",
            "evidence_type": "media_report",
            "original_source_key": source_id,
            "original_source_url": url,
            "official_confirmation": False,
        }

    # 6. Social media / Manual / Unknown
    return {
        "reliability_grade": "U",
        "confidence_status": "unknown",
        "reliability_reason": "확인 근거가 부족한 수동 등록 또는 일반 출처",
        "evidence_type": "unknown",
        "original_source_key": source_id or "unknown",
        "original_source_url": None,
        "official_confirmation": False,
    }
