# 📡 Gadget Radar (v2.0)

> **GitHub Actions + GitHub Pages 기반 서버 비용 0원의 개인 맞춤형 IT·펌웨어·루머 레이더 (Mobile-first PWA)**  
> 보유 기기와 관심 제품·기술의 정식/베타 펌웨어, 공식 보안 공지, 국내외 IT 뉴스, 네이버 블로그/카페 조기 신호, 이슈 클러스터를 **관련성 · 신뢰도 · 중요도** 기준으로 큐레이션합니다.

* **Live PWA:** https://stans184.github.io/gadget-radar/
* **Docs:** [Architecture](docs/architecture.md) · [Configuration](docs/configuration.md) · [Source Policy](docs/source-policy.md) · [Development Roadmap](docs/development-roadmap.md)

---

## ✨ 주요 기능 (v2.0)

### 1. 개인화 시스템 (Personalization)
* **보유 기기 / 관심 제품 / 보관됨 / Custom Product:** 카탈로그 제품(미출시 `Galaxy Z Fold 9`, `iPhone 18 Pro`, `Nintendo Switch 2` 등 포함) 및 사용자 정의 제품을 Web App에서 직접 상태 변경·등록·삭제
* **관심 기술 워치리스트 & 선호 출처:** `Apple Secure Enclave`, `Samsung Knox Vault`, `OLED`, `Foldable Hinge`, `On-device AI` 등 기술별 추적
* **Hybrid 설정 동기화:** Web App 즉시 로컬 반영 + `preferences.yaml` 내보내기/가져오기/GitHub 편집 + 단일 사용자 **세션 전용 Fine-grained PAT**(LocalStorage 저장 금지) 기반 SHA 충돌 검증 GitHub API 직접 커밋

### 2. 확장된 다국어·공식·네이버 정보 출처 & 독립 헬스 체크
* **펌웨어 정식 + 베타 독립 추적:** `iPhone 16 Pro`, `Galaxy S26 Ultra (SM-S948N/KOO)`, `Galaxy Z Fold 8 (SM-F971N/KOO)`, `Nintendo Switch`, `M1 MacBook Pro`, `PlayStation 5`, `ZMK`, `OpenWrt`, `Bazzite`, `Home Assistant`
* **공식 보안 & 뉴스룸:** Apple Security Releases, Android Security Bulletins, Samsung Mobile Security, Samsung Newsroom KR/Global
* **글로벌 & 국내 IT 매체:** MacRumors, 9to5Mac, The Verge, SamMobile, GSMArena, Nintendo Life, ZDNet Korea, 전자신문, GIGAZINE, PC Watch, GAME Watch, heise online, IT之家
* **네이버 블로그 & 카페 (Early Signal Policy):**
  * 란즈크 (`yeux1122`) 공개 RSS 연동 (`source_type: tipster`, 비공식 C 등급 정책)
  * 아사모 · 삼성스마트폰 카페 공식 Naver Search Open API(`cafearticle.json`) 연동 (비로그인·비우회 정책 준수, API 키 미설정 시 `unavailable` 투명 표시)
  * **수동 클리핑(Manual Clipping):** 자동 수집이 어려운 카페/SNS 링크를 앱 내에서 직접 등록·북마크
* **독립 헬스 대시보드 (`data/health.json`):** 정식 펌웨어 · 베타 펌웨어 · 뉴스 출처 · 번역기 · 파이프라인 상태 분리 추적

### 3. 정보 인텔리전스 (Classification · Clustering · Reliability · Scoring)
* **다국어 제품/브랜드/제품군 별칭 매칭 & 15종 Event Taxonomy**
* **Canonical URL 중복 제거 & Rule-based TF-IDF 이슈 클러스터링:** 동일 사건 보도 그룹화 및 **전체 기사 수 vs 확인된 독립 출처 수** 분리 (동일 블로그/팁스터 재인용 시 신뢰도 부풀림 방지)
* **신뢰도 프레임워크 (`S/A/B/C/D/U` + Claim Confidence):** 출처 신뢰도와 주장 확인 상태(`공식 확인`, `증거 확인`, `독립 교차확인`, `미확인` 등) 독립 표시
* **개인화 중요도 점수 (`config/scoring.yaml`):** 관련성 40% + 영향도 30% + 최신성 15% + 교차확인 15% + 세부 산정 근거 공개
* **원문 ↔ 한국어 자동 번역 전환:** 캐시 기반 무료 번역 + 전체/카드별 즉시 전환

### 4. 모바일 퍼스트 5-Tab PWA
* **5개 메인 탭:** `홈(브리핑)` · `기기(보유/관심/상세)` · `뉴스(고급 필터/클리핑)` · `이슈(클러스터)` · `설정(동기화/출처/헬스)`
* **Origin-safe Service Worker (`gadget-radar-pwa-v2`):** 다른 GitHub Pages 앱 캐시를 건드리지 않으며, HTTP 200만 캐싱하고 오프라인/Stale 데이터 경고 배지 표시
* **3단 테마 (`시스템 / 라이트 / 다크`)** 및 기존 `LocalStorage` 설치 버전 기록 무손실 유지

---

## 🚀 로컬 실행 및 테스트

```bash
# 1. Python 환경 구성 및 스키마/단위 테스트
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python -m scripts.schema --validate-configs
.venv/bin/python -m pytest -v scripts/tests

# 2. 데이터 수집 파이프라인 실행 (로컬)
.venv/bin/python scripts/fetch.py --skip-notify
.venv/bin/python -m scripts.schema --validate-data

# 3. 프론트엔드 테스트 · 로컬 개발 · 빌드
cd web
npm install
npm test
npm run dev
npm run build
```

## 🔔 GitHub Actions Secrets (선택)
* **알림:** `DISCORD_WEBHOOK_URL` / `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`
* **네이버 카페 공식 검색 API:** `NAVER_CLIENT_ID` + `NAVER_CLIENT_SECRET` ([네이버 개발자 센터](https://developers.naver.com) 비로그인 Search Open API)
