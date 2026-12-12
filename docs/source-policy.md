# Gadget Radar — Information Source & Reliability Policy

## 1. Source Categories

| `source_type` | Description | Default Grade Candidate |
|---|---|---|
| `official` | Manufacturer official docs, release notes, security bulletins, newsrooms | `S` |
| `certification` | Regulatory / certification filings | `A`–`S` |
| `technical_evidence` | Reproducible benchmarks, teardowns, technical tests | `A` |
| `professional_media` | Established IT media original reporting (`B`/`C`) or rumor citation (`C`) | `B` / `C` |
| `tipster` | Specialist leakers & IT bloggers (e.g., 란즈크 `yeux1122`) | `C`–`D` |
| `community` | User forums & public cafe boards (e.g., 아사모, 삼성스마트폰 카페) | `D` |
| `social_media` | Public SNS posts | `D` / `U` |
| `manual` | User-clipped links added inside the Web App | `U` (unless official URL) |

## 2. Reliability Grade vs. Claim Confidence

- **Source Reliability** describes the publisher's general category; **Claim Confidence** (`official`, `evidence_supported`, `independently_corroborated`, `unconfirmed`, `disputed`, `debunked`, `unknown`) describes verification status of the specific claim.
- **Anti-Inflation Rules:**
  - Reputable media quoting an unverified tipster or blog does **not** become `S`/`A` or `official` — it is capped at `C` / `unconfirmed`.
  - Multiple articles citing the **same** original source count as `1` identified original source, not independent corroboration.
  - Naver blogs (including 란즈크) and Naver cafes are **early signal detection sources** only — never auto-promoted to `S`/`A`.
  - Community issue reports are never presented as proven fleet-wide defect rates.

## 3. Compliance & Access Policy (Naver / External Sources)

- **Priority order:** Public RSS/Atom → Official Open API → Permitted public HTML → Manual Clipping.
- **Prohibited:** Login bypass, scraping member-only cafe content, bypassing CAPTCHA/403 blocks, collecting PII, or republishing full copyrighted posts.
- **Current Verification Results:**
  - **란즈크 Naver Blog (`yeux1122`):** Verified official public RSS (`https://rss.blog.naver.com/yeux1122.xml`, HTTP 200).
  - **Naver Cafes (아사모, 삼성스마트폰 카페):** Uses official non-login Naver Search Open API (`https://openapi.naver.com/v1/search/cafearticle.json`) when `NAVER_CLIENT_ID` & `NAVER_CLIENT_SECRET` are configured. Without API keys, status is honestly reported as `unavailable` (manual clipping supported).
  - **SamMobile RSS (`https://www.sammobile.com/feed/`):** Returns HTTP 200 on residential networks but may return HTTP 403 on GitHub Actions datacenter IPs. Access restrictions are respected (no bypass); last-known data is preserved and status is reported transparently in `data/health.json`, supplemented by official Samsung Newsroom KR/Global RSS feeds.
