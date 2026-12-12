# Gadget Radar — System Architecture

## 1. Backend-less Pipeline Architecture

```text
[Config YAML Files]
  devices.yaml · sources.yaml · topics.yaml · preferences.yaml · scoring.yaml
        │
        ▼
[GitHub Actions: scripts/fetch.py]
  1. Load & Validate Configs (scripts/schema.py)
  2. Firmware Collectors (scripts/adapters/firmware/)
     - GitHub Releases · RSS/Atom · HTML/JSON/Samsung FOTA
     - Separated Stable & Beta Health tracking
  3. News & Signal Collectors (scripts/adapters/news/)
     - RSS/Atom Global Media · Official Security Announcements
     - Naver Blog RSS · Naver Cafe Official Search API
  4. Normalize & Match (scripts/normalize.py, scripts/classify.py)
     - Brand / Product Family / Product Model / Topic / 15 Event Types
  5. Canonical URL & Exact Deduplication (scripts/deduplicate.py)
  6. Cached Zero-Cost Korean Translation (scripts/translate.py)
  7. Issue Clustering & Citation Tracking (scripts/cluster.py)
     - Product + Event + TF-IDF Cosine Similarity + Time Window
  8. Reliability & Confidence Assessment (scripts/reliability.py)
     - Source Policy vs Claim Evidence (Grades S / A / B / C / D / U)
  9. Personalized Importance Scoring (scripts/scoring.py)
     - 40% Relevance + 30% Impact + 15% Freshness + 15% Corroboration
 10. Health Aggregation & Snapshot Output (scripts/health.py)
     - data/state.json · data/news.json · data/issues.json
     - data/briefing.json · data/health.json
 11. Preference-Aware Deduplicated Alerts (scripts/notify.py)
        │
        ▼
[Vite + React 19 + TypeScript + Tailwind PWA] ──► [GitHub Pages]
```

## 2. Hybrid Storage & Security Model

- **GitHub Repository (Source of Truth for Collection):** `config/*.yaml` and `data/*.json`.
- **Browser `LocalStorage` (Per-Device Instant State):** Installed firmware versions (`gfr_installed_versions_v1` preserved), local personalization overrides, manual clippings, read/unread flags, bookmarks, theme, language.
- **GitHub API Direct Sync (Optional Single-User Mode):** Uses a user-provided Fine-grained PAT scoped strictly to `stans184/gadget-radar` `Contents: Read & Write`. The token is held **only in memory / `sessionStorage`** and is **never persisted in `LocalStorage`**, committed to git, or bundled via Vite env vars. Uses GitHub blob `sha` for conflict-safe commits.

## 3. Service Worker Isolation

- Uses dedicated cache namespace prefix `gadget-radar-pwa-` so other GitHub Pages projects under `https://stans184.github.io/` are never touched.
- Caches only HTTP `200` same-origin GET responses.
- Applies Network-First for `data/*.json` and HTML navigation (serving last-known-good cache offline with explicit offline/stale banner in UI).
