"""Product hierarchy, multilingual alias matching, and 15-type Event Taxonomy classifier."""

from __future__ import annotations

import re
from typing import Any

from scripts.normalize import compact_text, normalize_text

# 15-type Event Taxonomy (Spec Section 8.3)
EVENT_RULES: list[tuple[str, list[str]]] = [
    (
        "security_vulnerability",
        [
            r"\bcve-\d{4}-\d+\b",
            r"\bzero[- ]?day\b",
            r"\bvulnerabilit(?:y|ies)\b",
            r"\bexploit\b",
            r"\bsecurity flaw\b",
            r"보안\s*취약점",
            r"제로데이",
            r"취약점",
        ],
    ),
    (
        "security_patch",
        [
            r"\bsecurity\s*(?:patch|update|bulletin|release)\b",
            r"\bsmr\b",
            r"보안\s*패치",
            r"보안\s*업데이트",
            r"보안\s*공지",
        ],
    ),
    (
        "firmware_beta",
        [
            r"\bbeta\s*[0-9]*\b",
            r"\brc\s*[0-9]*\b",
            r"\bdeveloper\s*beta\b",
            r"\bpublic\s*beta\b",
            r"\bpre[- ]?release\b",
            r"베타\s*(?:업데이트|프로그램|배포|출시)?",
        ],
    ),
    (
        "firmware_stable",
        [
            r"\bfirmware\s*update\b",
            r"\bsystem\s*(?:software\s*)?update\b",
            r"\bsoftware\s*update\b",
            r"\bios\s+\d+\.\d+",
            r"\bmacos\s+\d+\.\d+",
            r"\bone\s*ui\s+\d+",
            r"펌웨어\s*업데이트",
            r"정식\s*업데이트",
            r"시스템\s*업데이트",
        ],
    ),
    (
        "known_defect",
        [
            r"\brecall\b",
            r"\bdefect\b",
            r"\bhardware\s*flaw\b",
            r"\bpeeling\b",
            r"\bgreen\s*line\b",
            r"\bburn[- ]?in\b",
            r"결함",
            r"리콜",
            r"불량",
            r"도장\s*벗겨짐",
        ],
    ),
    (
        "user_issue",
        [
            r"\bbattery\s*drain\b",
            r"\boverheat(?:ing)?\b",
            r"\bcrash(?:ing|es)?\b",
            r"\bfreeze\b",
            r"\buser(?:s)?\s*(?:report|complain)\b",
            r"\bbug\b",
            r"\bissue(?:s)?\b",
            r"배터리\s*(?:광탈|이슈|문제)",
            r"발열",
            r"오류",
            r"버그",
            r"먹통",
            r"후기",
            r"제보",
        ],
    ),
    (
        "official_response",
        [
            r"\bofficially\s*(?:confirmed|acknowledged|addressed)\b",
            r"\bstatement\s*from\b",
            r"\bsamsung\s*(?:confirms|responds)\b",
            r"\bapple\s*(?:confirms|acknowledges)\b",
            r"공식\s*입장",
            r"공식\s*대응",
            r"공식\s*확인",
        ],
    ),
    (
        "leak",
        [
            r"\bleak(?:ed|s|er)?\b",
            r"\bcad\s*render\b",
            r"\bschematic\b",
            r"\bhands[- ]?on\s*leak\b",
            r"유출",
            r"실물\s*유출",
            r"렌더링",
            r"リーク",
            r"爆料",
        ],
    ),
    (
        "rumor",
        [
            r"\brumor(?:ed|s)?\b",
            r"\brumour(?:ed|s)?\b",
            r"\bpurported\b",
            r"\breportedly\b",
            r"\ballegedly\b",
            r"\btipster\b",
            r"루머",
            r"소문",
            r"전망",
            r"추정",
            r"消息称",
        ],
    ),
    (
        "benchmark",
        [
            r"\bgeekbench\b",
            r"\bbenchmark\b",
            r"\b3dmark\b",
            r"\bantutu\b",
            r"벤치마크",
            r"성능\s*테스트",
            r"긱벤치",
        ],
    ),
    (
        "review",
        [
            r"\breview\b",
            r"\bhands[- ]?on\b",
            r"\btested\b",
            r"\bcomparison\b",
            r"리뷰",
            r"사용기",
            r"비교",
        ],
    ),
    (
        "hardware_specification",
        [
            r"\bspec(?:s|ification)?\b",
            r"\bchipset\b",
            r"\bmah\b",
            r"\bnits\b",
            r"\brefresh\s*rate\b",
            r"\bcamera\s*sensor\b",
            r"스펙",
            r"사양",
            r"배터리\s*용량",
        ],
    ),
    (
        "product_announcement",
        [
            r"\bannounc(?:ed|es|ing)\b",
            r"\bunveil(?:ed|s)\b",
            r"\bofficially\s*revealed\b",
            r"\bkeynote\b",
            r"\bunpacked\b",
            r"공식\s*발표",
            r"공개",
        ],
    ),
    (
        "product_release",
        [
            r"\blaunch(?:ed|es|ing)?\b",
            r"\brelease\s*date\b",
            r"\bnow\s*available\b",
            r"\bpre[- ]?order\b",
            r"출시",
            r"사전\s*예약",
            r"발매",
        ],
    ),
    (
        "technology_trend",
        [
            r"\boled\b",
            r"\bsilicon[- ]?carbon\b",
            r"\bon[- ]?device\s*ai\b",
            r"\bthunderbolt\b",
            r"\bwi[- ]?fi\s*[78]\b",
            r"\bsnapdragon\b",
            r"\bapple\s*silicon\b",
            r"차세대",
            r"기술\s*동향",
        ],
    ),
]


def _alias_in_text(alias: str, norm_text: str, comp_text: str) -> bool:
    norm_alias = normalize_text(alias)
    if not norm_alias:
        return False
    # Short ASCII aliases (<= 4 chars like "ps5", "ios", "m5", "s26") need word boundaries
    if re.fullmatch(r"[a-z0-9 ]+", norm_alias) and len(norm_alias) <= 5:
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(norm_alias)}(?![a-z0-9])", norm_text))
    if norm_alias in norm_text:
        return True
    comp_alias = compact_text(alias)
    return len(comp_alias) >= 3 and comp_alias in comp_text


def classify_article(
    title: str,
    summary: str,
    *,
    title_ko: str | None = None,
    summary_ko: str | None = None,
    devices_cfg: list[dict[str, Any]],
    custom_products: list[dict[str, Any]],
    topics_cfg: dict[str, Any],
    hint_events: list[str] | None = None,
    owned_ids: set[str],
    watched_ids: set[str],
    watched_topic_ids: set[str],
) -> dict[str, Any]:
    """Classify article into Brand/Family/Product/Topic/Event Taxonomy and relevance tier."""
    combined_title = f"{title} {title_ko or ''}"
    combined_all = f"{title}\n{title_ko or ''}\n{summary}\n{summary_ko or ''}"

    norm_title = normalize_text(combined_title)
    comp_title = compact_text(combined_title)
    norm_all = normalize_text(combined_all)
    comp_all = compact_text(combined_all)

    product_ids: list[str] = []
    title_product_ids: list[str] = []
    brands: set[str] = set()
    product_families: set[str] = set()

    # 1. Exact Product Model matching (Catalog + Custom Products)
    all_products = list(devices_cfg) + [
        {
            "id": cp["id"],
            "name": cp["name"],
            "brand": cp.get("manufacturer", ""),
            "product_family": cp.get("category", ""),
            "aliases": [cp["name"], *(cp.get("search_keywords") or []), *(cp.get("aliases") or [])],
        }
        for cp in custom_products
        if isinstance(cp, dict) and cp.get("id") and cp.get("name")
    ]

    for prod in all_products:
        pid = str(prod["id"])
        aliases = [str(prod["name"]), *(str(a) for a in (prod.get("aliases") or []))]
        in_title = any(_alias_in_text(a, norm_title, comp_title) for a in aliases)
        in_body = in_title or any(_alias_in_text(a, norm_all, comp_all) for a in aliases)
        if in_body:
            if pid not in product_ids:
                product_ids.append(pid)
            if in_title and pid not in title_product_ids:
                title_product_ids.append(pid)
            if prod.get("brand"):
                brands.add(str(prod["brand"]))
            if prod.get("product_family"):
                product_families.add(str(prod["product_family"]))

    # 2. Brand & Product Family matching (kept separate from exact model IDs)
    for brand_entry in topics_cfg.get("brands") or []:
        bname = str(brand_entry.get("name") or "")
        if any(_alias_in_text(a, norm_all, comp_all) for a in (brand_entry.get("aliases") or [])):
            if bname:
                brands.add(bname)
        for fam in brand_entry.get("families") or []:
            fname = str(fam.get("name") or "")
            if any(_alias_in_text(a, norm_all, comp_all) for a in (fam.get("aliases") or [])):
                if fname:
                    product_families.add(fname)
                if bname:
                    brands.add(bname)

    # 3. Technology Topic matching
    topic_ids: list[str] = []
    for topic in topics_cfg.get("topics") or []:
        tid = str(topic.get("id") or "")
        terms = topic.get("terms") or []
        if tid and any(_alias_in_text(str(t), norm_all, comp_all) for t in terms):
            topic_ids.append(tid)

    # 4. Event Taxonomy (15 event types)
    event_types: list[str] = list(hint_events or [])
    for ev_name, patterns in EVENT_RULES:
        if ev_name in event_types:
            continue
        if any(re.search(pat, combined_all, re.IGNORECASE) for pat in patterns):
            event_types.append(ev_name)

    if not event_types:
        event_types.append("technology_trend")

    # 5. Relevance Tier (Spec Section 8.4: distinguish personalized vs general IT news)
    owned_families = {
        str(d.get("product_family"))
        for d in devices_cfg
        if d.get("id") in owned_ids and d.get("product_family")
    }
    watched_families = {
        str(d.get("product_family"))
        for d in devices_cfg
        if d.get("id") in watched_ids and d.get("product_family")
    }

    has_owned_match = any(pid in owned_ids for pid in product_ids)
    has_watched_match = any(pid in watched_ids for pid in product_ids)
    has_topic_match = any(tid in watched_topic_ids for tid in topic_ids)
    has_family_match = bool(product_families & (owned_families | watched_families))

    if has_owned_match:
        relevance_tier = "owned_product"
    elif has_watched_match:
        relevance_tier = "watched_product"
    elif has_family_match and (bool(title_product_ids) or bool(topic_ids) or any(
        e in event_types for e in ("security_vulnerability", "security_patch", "firmware_stable", "firmware_beta", "user_issue", "known_defect", "product_announcement")
    )):
        relevance_tier = "product_family"
    elif has_topic_match:
        relevance_tier = "watched_topic"
    else:
        relevance_tier = "general"

    return {
        "brands": sorted(brands),
        "product_families": sorted(product_families),
        "product_ids": product_ids,
        "title_match_products": title_product_ids,
        "topic_ids": topic_ids,
        "event_types": event_types,
        "relevance_tier": relevance_tier,
        "is_personalized": relevance_tier != "general",
    }
