# 📡 Gadget Firmware & News Radar

> **GitHub Actions + GitHub Pages로 운영하는 서버 비용 0원의 개인 맞춤형 펌웨어·가젯 레이더**  
> 내가 보유한 전자기기의 최신 펌웨어 업데이트와 관심 신제품 소식을 매일 아침 한눈에 확인하세요.

---

## 📌 프로젝트 배경 및 차별점

기존의 펌웨어 확인 및 뉴스 트래킹 도구는 다음과 같은 한계가 있습니다.
* **단일 생태계 한정:** `ipsw.me` 같은 서비스는 Apple 기기에만 특화되어 있어 카메라, 커스텀 키보드, UMPC, 공유기 등을 통합 관리할 수 없음
* **높은 관리 피로도:** 범용 웹페이지 감시 도구(`changedetection.io` 등)는 별도 서버가 필요하거나 페이지 레이아웃 변경으로 인한 오탐(노이즈)이 잦음
* **보유 장비 상태 부재:** 단순 RSS 애그리게이터는 뉴스만 나열할 뿐, "내가 가진 기기의 현재 설치 버전 vs 최신 버전" 비교를 지원하지 않음

**Gadget Firmware & News Radar**는 `devices.yaml`에 내 장비 목록과 관심 키워드만 적어두면, GitHub Actions가 매일 자동으로 데이터를 수집해 **업데이트가 필요한 기기만 최상단에 띄워주는 개인화 대시보드**를 제공합니다.

---

## ✨ 주요 기능

### 1. 3종 하이브리드 수집 어댑터 (Python)
* **GitHub Releases 어댑터:** QMK/ZMK 키보드, OpenWrt, UMPC 커뮤니티 툴 등 오픈소스 펌웨어 자동 추적
* **RSS / Atom 어댑터:** `ipsw.me` 피드, 주요 IT 매체(The Verge, GSMArena 등), 제조사 뉴스룸 수집
* **정적 HTML / JSON 파서 어댑터:** 제조사 공식 지원 페이지에서 CSS 선택자나 정규식으로 최신 버전 문자열 추출

### 2. 개인화 대시보드 & 스마트 알림
* **🔄 내 설치 버전 동기화 (`LocalStorage`):** 브라우저에서 각 기기의 현재 버전을 기록하고 `업데이트 완료`를 클릭하면, 최신 버전과 비교해 업데이트가 필요한 기기만 상단에 강조 표시
* **📰 신제품·루머 키워드 레이더:** `Thunderbolt 5`, `OLED`, `Handheld` 등 관심 키워드가 포함된 기사만 필터링해 별도 브리핑 탭에 정리
* **🩺 수집기 헬스 체크 (Source Health):** 제조사 웹페이지 구조 변경 등으로 파싱이 실패하면 조용히 누락되지 않고 대시보드에 `파싱 점검 필요` 배지 표시
* **🏷️ 변경점 자동 태깅 & 푸시 알림:** 릴리즈 노트에서 `Security`, `Fix`, `New Feature`, `Beta` 키워드를 자동 태깅하고, 신규 버전이 감지된 날에만 Discord/Telegram Webhook 알림 발송

---

## 🎨 UI/UX 방향성

* **아침 30초 브리핑 헤더:** 최상단에 `업데이트 대기 N건` · `최근 7일 신규 릴리즈` · `오늘의 관심 신제품` · `마지막 수집 시각` 요약 카드 배치
* **액션 우선 정렬 + 카테고리 칩:** 가나다순 대신 **`업데이트 필요` → `최근 릴리즈` → `최신 유지 중`** 순으로 자동 정렬하고, 카테고리 칩(`카메라`, `PC/UMPC`, `오디오`, `네트워크`)으로 즉시 필터링
* **인라인 릴리즈 노트 아코디언:** 외부 링크로 매번 이동하지 않고 카드 안에서 핵심 변경사항(Changelog)과 이전 버전 히스토리를 바로 펼쳐 확인

---

## ⚙️ 시스템 아키텍처 (Backend-less)

```text
[GitHub Actions (Cron: 매일 08:00 KST / 수동 실행)]
        │
        ▼
[Python 수집기 (scripts/fetch.py)] ◄── config/devices.yaml & keywords.yaml
        │  (GitHub API / RSS / HTML 파싱 + 개별 예외 격리)
        ▼
[Diff 비교 & 데이터 갱신] ──► (신규 버전 감지 시) Discord / Telegram Webhook 알림
        │
        ▼
[data/state.json & data/news.json 커밋]
        │
        ▼
[Vite + React 정적 빌드] ──► [GitHub Pages 자동 배포]
```

### 설정 파일 예시 (`config/devices.yaml`)
```yaml
devices:
  - id: "zmk-firmware"
    name: "커스텀 키보드 (ZMK)"
    category: "Keyboard"
    adapter: "github_release"
    source: "zmkfirmware/zmk"

  - id: "iphone-ios"
    name: "iPhone (iOS)"
    category: "Mobile"
    adapter: "rss"
    source: "https://ipsw.me/rss"
    filter_keyword: "iOS"

  - id: "sony-a7c2"
    name: "Sony A7C II"
    category: "Camera"
    adapter: "html_regex"
    source: "https://www.sony.co.kr/electronics/support/..."
    pattern: "Ver\\.\\s*([0-9]+\\.[0-9]+)"
```

---

## 🛠️ 기술 스택 및 폴더 구조

* **Collector (Automation):** Python 3.11+, `httpx`, `feedparser`, `beautifulsoup4`, `pyyaml`
* **Frontend:** Vite, React, TypeScript, Tailwind CSS
* **CI/CD & Hosting:** GitHub Actions, GitHub Pages

```text
gadget-firmware-radar/
├── config/
│   ├── devices.yaml        # 추적할 내 장비 및 소스 목록
│   └── keywords.yaml       # 신제품/루머 필터링 키워드 및 RSS 목록
├── scripts/
│   ├── adapters/           # github.py, rss.py, html_parser.py
│   ├── notify.py           # Discord / Telegram Webhook 발송
│   └── fetch.py            # 메인 수집 및 state.json Diff 스크립트
├── data/
│   ├── state.json          # 자동 갱신되는 펌웨어 최신 상태 및 헬스 로그
│   └── news.json           # 자동 갱신되는 키워드 필터링 가젯 뉴스
├── web/                    # Vite + React 정적 대시보드 프론트엔드
└── .github/workflows/
    └── update-and-deploy.yml
```

---

## 🗺️ 개발 로드맵

- [ ] **Phase 1 (MVP):** `devices.yaml` 스키마 확정, GitHub Releases / RSS 수집기 구현, 기본 대시보드 UI 및 GitHub Actions 자동 배포 연동
- [ ] **Phase 2 (개인화):** `LocalStorage` 기반 내 설치 버전 비교 기능, `업데이트 완료` 토글, 수집기 헬스 체크 배지 추가
- [ ] **Phase 3 (확장):** HTML 정규식 파서 어댑터 추가, 릴리즈 노트 키워드 자동 태깅, Discord/Telegram Webhook 알림 연동

---

## 🚀 로컬 테스트

```bash
# 1. 수집 스크립트 수동 실행
pip install -r scripts/requirements.txt
python scripts/fetch.py

# 2. 프론트엔드 로컬 확인
cd web
npm install
npm run dev
```