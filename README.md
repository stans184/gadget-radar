# 📡 Gadget Firmware & News Radar

> **GitHub Actions + GitHub Pages로 운영하는 서버 비용 0원의 개인 맞춤형 펌웨어·베타·글로벌 가젯 레이더 (PWA)**  
> 스마트폰 홈 화면에 웹 앱으로 추가해 내가 보유한 전자기기의 최신 정식/베타 펌웨어와 전 세계 신제품·루머를 매일 아침 한눈에 확인하세요.

---

## ✨ 주요 기능

### 1. 3종 하이브리드 수집 어댑터 + 베타 채널 병행 추적 (`scripts/`)
* **GitHub Releases 어댑터 (`github.py`):** ZMK 키보드, OpenWrt, Bazzite(UMPC), Home Assistant 등 오픈소스 정식·프리릴리즈(Beta/RC) 추적
* **RSS / Atom 어댑터 (`rss.py`):** Apple Developer Releases(iOS·macOS Beta/RC), SamMobile(One UI Beta) 등 피드 추적
* **정적 HTML / JSON / Samsung FOTA 어댑터 (`html_parser.py`):**
  * `api.ipsw.me` 공식 서명 펌웨어 (iPhone 16 Pro, M1 MacBook Pro)
  * 삼성 공식 한국 자급제(`KOO`) 변경 이력 페이지 (`Galaxy S26 Ultra SM-S948N`, `Galaxy Z Fold 8 SM-F971N`)
  * 한국닌텐도 공식 업데이트 페이지 (`Nintendo Switch`)

### 2. 글로벌 신제품·루머 뉴스 레이더 + 한국어 자동 번역 (`translate.py`)
* **전 세계 테크 뉴스 & 루머 수집:** 미국/글로벌(The Verge, 9to5Mac, MacRumors, SamMobile, GSMArena, Nintendo Life), 한국(ZDNet Korea, 전자신문), 일본(GIGAZINE, PC Watch, GAME Watch), 독일(heise online), 중국(IT之家)
* **원문 ↔ 한국어 번역 전환:** 수집 시 무료 번역 + JSON 캐시로 한국어 번역을 저장하며, 대시보드 전체 또는 개별 카드에서 **한국어 번역 / 해외 원문**을 즉시 토글 가능

### 3. 모바일 퍼스트 PWA 대시보드 (`web/`)
* **홈 화면 웹 앱 지원:** `manifest.webmanifest`, 앱 아이콘, iOS Safe Area, Service Worker(네트워크 우선 + 오프라인 폴백), 하단 고정 탭바
* **3단 테마 전환:** `시스템` / `라이트` / `다크` 토글 + 모바일 상태바 `theme-color` 실시간 연동
* **내 설치 버전 동기화 (`LocalStorage`):** 기기별 현재 설치 버전 입력, 원클릭 `업데이트 완료` 및 `베타 설치됨` 동기화, JSON 백업/복원 지원
* **액션 우선 정렬 & 헬스 체크:** `업데이트 필요` → `파싱 점검 필요` → `최근 7일 릴리즈` → `최신 유지 중` 순 자동 정렬, 파싱 실패 시 기존 데이터 유지 + 경고 배지
* **자동 태깅 & Webhook 알림 (`notify.py`):** `Security`, `Fix`, `New Feature`, `Beta` 자동 태깅, 신규 정식/베타 릴리즈 감지 시에만 Discord / Telegram Webhook 알림 발송

---

## ⚙️ 시스템 아키텍처 (Backend-less)

```text
[GitHub Actions (Cron: 매일 08:00 KST / 수동 실행)]
        │
        ▼
[Python 수집기 (scripts/fetch.py)] ◄── config/devices.yaml & keywords.yaml
        │  (GitHub API / RSS / HTML·JSON·Samsung Doc 파싱 + 무료 한국어 번역 캐시)
        ▼
[Diff 비교 & 데이터 갱신] ──► (신규 정식/베타 감지 시) Discord / Telegram Webhook
        │
        ▼
[data/state.json & data/news.json 커밋]
        │
        ▼
[Vite + React + Tailwind PWA 빌드] ──► [GitHub Pages 자동 배포]
```

---

## 📂 폴더 구조

```text
gadget-firmware-radar/
├── config/
│   ├── devices.yaml        # 내 보유 기기 5종 + 예시 기기 및 베타 추적 소스
│   └── keywords.yaml       # 글로벌 국가별 뉴스 RSS 및 다국어 키워드 설정
├── scripts/
│   ├── adapters/           # base.py, github.py, rss.py, html_parser.py
│   ├── tagging.py          # Security / Fix / New Feature / Beta 자동 태깅
│   ├── translate.py        # 캐시 기반 무료 한국어 번역기
│   ├── notify.py           # Discord / Telegram Webhook 발송
│   ├── fetch.py            # 메인 수집·번역·Diff 오케스트레이터
│   └── tests/              # pytest 단위 테스트
├── data/
│   ├── state.json          # 최신 펌웨어 상태, 히스토리, 베타, 헬스 로그
│   └── news.json           # 글로벌 키워드 필터링 뉴스 (원문 + 한국어)
├── web/                    # Vite + React + TypeScript + Tailwind PWA 대시보드
└── .github/workflows/
    └── update-and-deploy.yml
```

---

## 🚀 로컬 실행 및 테스트

```bash
# 1. Python 수집기 실행 & 테스트
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python -m pytest -v scripts/tests
.venv/bin/python scripts/fetch.py --skip-notify

# 2. 프론트엔드 로컬 확인
cd web
npm install
npm run dev
```

## 🔔 GitHub Pages & 알림 설정

1. **GitHub Pages 활성화:** 저장소 `Settings → Pages → Build and deployment → Source`를 **GitHub Actions**로 설정
2. **Webhook 알림 (선택):** 저장소 `Settings → Secrets and variables → Actions`에 아래 시크릿을 등록하면 신규 릴리즈가 감지된 날에만 알림이 발송됩니다.
   * Discord: `DISCORD_WEBHOOK_URL`
   * Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`

---

## 🗺️ 개발 로드맵

- [x] **Phase 1 (MVP):** `devices.yaml` 스키마 확정, GitHub Releases / RSS 수집기 구현, 기본 대시보드 UI 및 GitHub Actions 자동 배포 연동
- [x] **Phase 2 (개인화):** `LocalStorage` 기반 내 설치 버전 비교, `업데이트 완료` / `베타 설치됨` 토글, 백업/복원, 수집기 헬스 체크 배지, 모바일 PWA + 3단 테마
- [x] **Phase 3 (확장):** HTML/JSON/Samsung 공식 파서 어댑터, 베타 채널 추적, 글로벌 다국어 뉴스 + 원문/한국어 번역 토글, 자동 태깅, Discord/Telegram Webhook 알림 연동
