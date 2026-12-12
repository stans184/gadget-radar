"""Text, alias, canonical URL, and version normalization helpers."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

TRACKING_PARAM_PREFIXES = ("utm_", "mc_", "fbclid", "gclid", "yclid", "igshid")
TRACKING_PARAM_EXACT = {
    "ref",
    "ref_src",
    "ref_url",
    "ocid",
    "ncid",
    "cmpid",
    "source",
    "s",
    "t",
    "spm",
    "from",
}


def normalize_text(text: str) -> str:
    """NFKC-normalize, lowercase, and unify punctuation/whitespace for alias matching."""
    if not text:
        return ""
    norm = unicodedata.normalize("NFKC", text).lower()
    norm = re.sub(r"[-_/·•]+", " ", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    return norm


def compact_text(text: str) -> str:
    """Remove all spaces for Korean/English compound matching (e.g. '폴드 8' == '폴드8')."""
    return re.sub(r"\s+", "", normalize_text(text))


def title_hash(title: str) -> str:
    cleaned = re.sub(r"[^a-z0-9가-힣ぁ-んァ-ン一-龥]+", "", normalize_text(title))
    return hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:16]


def canonicalize_url(raw_url: str) -> str:
    """Normalize URL by stripping known tracking params while keeping meaningful query params."""
    if not raw_url:
        return ""
    parsed = urlparse(raw_url.strip())
    scheme = (parsed.scheme or "https").lower()
    netloc = parsed.netloc.lower()
    if netloc.startswith("www."):
        netloc = netloc[4:]
    path = re.sub(r"/+$", "", parsed.path) or "/"

    kept_params: list[tuple[str, str]] = []
    for k, v in parse_qsl(parsed.query, keep_blank_values=False):
        kl = k.lower()
        if kl in TRACKING_PARAM_EXACT or any(kl.startswith(p) for p in TRACKING_PARAM_PREFIXES):
            continue
        kept_params.append((k, v))
    kept_params.sort()
    query = urlencode(kept_params)

    # Preserve fragment only for anchor-based official bulletins (e.g. #smr-dec-2026)
    fragment = parsed.fragment if parsed.fragment else ""
    return urlunparse((scheme, netloc, path, "", query, fragment))


def extract_cves(text: str) -> list[str]:
    return sorted({m.upper() for m in re.findall(r"\bCVE-\d{4}-\d{4,7}\b", text, re.IGNORECASE)})


def parse_version_tuple(version: str | None) -> tuple[int, ...] | None:
    """Extract core numeric version tuple (excluding beta/rc suffix numbers)."""
    if not version:
        return None
    cleaned = version.strip().lstrip("vV")
    # Exclude alphanumeric Samsung firmware builds like S948NKSS7BZL5
    if re.match(r"^[A-Z]\d{3}[A-Z]", version.strip()):
        return None
    core = re.split(r"[\s\-_]?(?:beta|rc|alpha|preview)\b", cleaned, maxsplit=1, flags=re.IGNORECASE)[0]
    nums = re.findall(r"\d+", core)
    if not nums:
        return None
    return tuple(int(n) for n in nums[:5])


def compare_versions(a: str | None, b: str | None) -> int | None:
    """Compare version a vs b. Returns -1 (a<b), 0 (a==b), 1 (a>b), or None if non-comparable."""
    if not a or not b:
        return None
    na = normalize_text(a).lstrip("v")
    nb = normalize_text(b).lstrip("v")
    if na == nb:
        return 0
    ta = parse_version_tuple(a)
    tb = parse_version_tuple(b)
    if ta is not None and tb is not None:
        max_len = max(len(ta), len(tb))
        pa = ta + (0,) * (max_len - len(ta))
        pb = tb + (0,) * (max_len - len(tb))
        if pa < pb:
            return -1
        if pa > pb:
            return 1
        # Same numeric core: beta/rc is older than stable
        a_beta = bool(re.search(r"\b(beta|rc|alpha|preview)\b", na))
        b_beta = bool(re.search(r"\b(beta|rc|alpha|preview)\b", nb))
        if a_beta != b_beta:
            return -1 if a_beta else 1
        return 0
    return None
