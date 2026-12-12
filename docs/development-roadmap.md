# Gadget Radar — Development Roadmap & Gap Analysis (v2.0)

## 1. Initial Repository Assessment (Baseline: `e3f87b2`)

- **Repository:** `https://github.com/stans184/gadget-radar` (renamed from `gadget-firmware-radar`)
- **Working Tree:** Clean on `main`, fast-forwarded to `e3f87b2`
- **Existing Strengths (Preserved):**
  - Backend-less pipeline (`scripts/fetch.py`, GitHub Actions cron + Pages deploy)
  - 3 Firmware adapters (`github.py`, `rss.py`, `html_parser.py` with IPSW JSON & Samsung FOTA/Doc)
  - Zero-cost cached Korean translation (`translate.py`) & changelog tagging (`tagging.py`)
  - Discord & Telegram webhook notifications (`notify.py`)
  - Mobile-first React 19 + TypeScript + Tailwind v4 PWA with 3-way theme & `LocalStorage` version sync

## 2. Gap Analysis (v1 → v2.0 Spec)

| Area | v1 Baseline | v2.0 Target | Action |
|---|---|---|---|
| Repo Naming | `gadget-firmware-radar` in 6 files | `gadget-radar` everywhere | Update metadata, Vite base path, SW, workflows |
| Service Worker | Generic `gfr-pwa-v1` deletes any non-matching cache on origin | `gadget-radar-pwa-v2` scoped deletion, HTTP 2xx only, offline/stale signaling | Upgrade `web/public/sw.js` + online/offline UI |
| Configuration | `devices.yaml` + `keywords.yaml` | Separated `devices.yaml`, `sources.yaml`, `topics.yaml`, `preferences.yaml`, `scoring.yaml` + validation | Add separated configs & schema validator (`validate.py`) |
| Personalization | Static `owned` flag in YAML | Owned / Watching / Archived / Custom Products + Watched Technologies + Preferred Sources + Event Prefs | Full CRUD in Web App + Hybrid Local/Remote Sync |
| Source Expansion | 9 firmware devices + 13 RSS feeds | Official security (Apple/Android/Samsung Newsroom), PS5, Naver Blog (란즈크 RSS), Naver Cafe (Official Open API + Manual Fallback), Manual Clipping | Modular `adapters/firmware/` + `adapters/news/` |
| Health Monitoring | Beta failures silently ignored; single device status | Independent Stable, Beta, News, Translation, Pipeline health (`data/health.json`) | Add `scripts/health.py` + `data/health.json` |
| Intelligence | Simple substring keyword match | Multilingual alias matching, 15 Event Types, Exact Dedup, TF-IDF Issue Clustering, Original Source tracking, Reliability S/A/B/C/D/U, Personalized Importance Scoring | Add `normalize.py`, `classify.py`, `deduplicate.py`, `cluster.py`, `reliability.py`, `scoring.py` |
| UI Navigation | 3 tabs (`Firmware`, `News`, `Settings`) | 5 tabs (`Home`, `Devices`, `News`, `Issues`, `Settings`) + Product Detail view + Read/Bookmark + Manual Clipping | Refactor and expand `web/src/` preserving existing components |
| CI/CD & Testing | Single deploy workflow, 6 pytest tests | Dedicated `ci.yml` + `update-and-deploy.yml`, comprehensive Python pytest suite + Vitest frontend test suite | Add CI workflow, expand pytest, add Vitest |

## 3. Execution Plan

- **Phase 4 (P0 — Foundation & Personalization):** Repo rename, SW namespace isolation, separated YAML configs + validator, CI workflow, Hybrid Local/Remote personalization & session-only GitHub API sync, LocalStorage migration.
- **Phase 5 (P0 — Source Expansion & Data Quality):** Modular firmware/news adapters, verified official security & newsroom feeds, Naver Blog RSS (란즈크 `yeux1122`), Naver Cafe official Search API adapter with transparent `unavailable`/`manual-only` fallback, Manual Clipping, separated Stable/Beta/News/Translation/Pipeline health (`health.json`), SamMobile 403 graceful handling.
- **Phase 6 (P1 — Information Intelligence):** Brand/Family/Model hierarchy & multilingual alias normalization, 15-type Event Taxonomy, personalized vs general relevance filtering, canonical URL dedup, TF-IDF cosine similarity Issue Clustering, original source & citation tracking, Reliability Framework (S/A/B/C/D/U + Confidence Status), configurable Importance Scoring (40/30/15/15), `issues.json` & `briefing.json`.
- **Phase 7 (P1 — UI/UX & Notification):** 5-Tab PWA (`Home`, `Devices`, `News`, `Issues`, `Settings`), Product Detail drawer, advanced News filters & sorting, Read/Unread & Bookmarks, Manual Clipping modal, notification dedup & preference filtering, Offline/Stale indicators, Vitest suite.
- **Phase 8 (P2 — Future Optional):** Cross-device OAuth sync backend, local embeddings, optional LLM summaries, tipster accuracy history, mention trend charts.
