# Gadget Radar — Configuration Guide

All collector behavior is driven by five validated YAML files under `config/`:

| File | Responsibility |
|---|---|
| `config/devices.yaml` | Supported product catalog (devices, firmware adapters, optional beta trackers, lifecycle metadata) |
| `config/sources.yaml` | Information sources (official, media, blog, cafe, community), adapter type, reliability policy, retention |
| `config/topics.yaml` | Product aliases & watched technology topics with multilingual terms |
| `config/preferences.yaml` | User personalization (`schema_version`, `owned_devices`, `watchlist`, `archived_devices`, `custom_products`, `watched_topics`, `enabled_sources`, `monitoring_types`, `notifications`) |
| `config/scoring.yaml` | Importance weights (`relevance`, `impact`, `freshness`, `corroboration`), clustering thresholds, display priority cutoffs, retention windows |

## Validating Configurations Locally

```bash
.venv/bin/python -m scripts.schema --validate-configs
```

## Hybrid Sync: Local vs Remote

1. **Instant Local Editing:** Changes made in the Web App (`Settings` / `Devices` / `Manual Clipping`) immediately affect your UI view and are marked **Local Pending**.
2. **Applying to GitHub Actions Collector (Remote):**
   - **Option A (No Token — Fallback):** Click **YAML/JSON 내보내기** or **GitHub에서 편집** to paste updated `config/preferences.yaml` / `config/devices.yaml` / `config/sources.yaml` directly on GitHub.
   - **Option B (Direct API Commit):** Enter a Fine-grained PAT (held in session memory only, never saved to `LocalStorage`) in `Settings → 원격 동기화` and click **GitHub에 저장**. The app performs a SHA-checked commit, triggering `.github/workflows/update-and-deploy.yml`.

## Optional GitHub Actions Secrets

| Secret | Purpose |
|---|---|
| `DISCORD_WEBHOOK_URL` | Discord alert notifications |
| `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` | Telegram alert notifications |
| `NAVER_CLIENT_ID` & `NAVER_CLIENT_SECRET` | Official Naver Open API (`cafearticle.json` / `blog.json`) for public Naver Cafe searches |
