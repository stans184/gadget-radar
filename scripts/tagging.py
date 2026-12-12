"""Automatic changelog & release tagging utilities."""

from __future__ import annotations

import re

TAG_RULES: list[tuple[str, list[str]]] = [
    (
        "Beta",
        [
            r"\bbeta\b",
            r"\brc[0-9]*\b",
            r"\balpha\b",
            r"\bpreview\b",
            r"\bcanary\b",
            r"\bpre[- ]?release\b",
            r"베타",
            r"프리뷰",
        ],
    ),
    (
        "Security",
        [
            r"\bsecurity\b",
            r"\bcve-\d{4}-\d+\b",
            r"\bvulnerabilit(?:y|ies)\b",
            r"\bexploit\b",
            r"\bxss\b",
            r"\bprivilege escalation\b",
            r"보안",
            r"취약점",
        ],
    ),
    (
        "Fix",
        [
            r"\bfix(?:ed|es|ing)?\b",
            r"\bbug(?:s|fix)?\b",
            r"\bcrash(?:es|ing)?\b",
            r"\bstability\b",
            r"\bresolv(?:e|ed|es)\b",
            r"\bpatch\b",
            r"안정성",
            r"수정",
            r"오류",
            r"개선",
            r"버그",
        ],
    ),
    (
        "New Feature",
        [
            r"\bfeature(?:s)?\b",
            r"\bnew\b",
            r"\badd(?:ed|s|ing)?\b",
            r"\bsupport(?:s|ed|ing)?\b",
            r"\bintroduc(?:e|ed|es|ing)\b",
            r"신기능",
            r"신규",
            r"추가",
            r"지원",
            r"기능",
        ],
    ),
]


def detect_tags(
    version: str = "",
    title: str = "",
    changelog: str = "",
    is_prerelease: bool = False,
) -> list[str]:
    """Return ordered list of detected tags for a release."""
    combined = f"{version}\n{title}\n{changelog}".lower()
    tags: list[str] = []

    if is_prerelease:
        tags.append("Beta")

    for tag_name, patterns in TAG_RULES:
        if tag_name in tags:
            continue
        if any(re.search(pat, combined, re.IGNORECASE) for pat in patterns):
            tags.append(tag_name)

    return tags


def is_beta_version(version: str = "", title: str = "", is_prerelease: bool = False) -> bool:
    """Determine if a release represents a beta/RC/prerelease build."""
    if is_prerelease:
        return True
    combined = f"{version} {title}".lower()
    return any(
        re.search(pat, combined, re.IGNORECASE)
        for pat in TAG_RULES[0][1]
    )
