import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Languages,
  Monitor,
  Moon,
  RotateCcw,
  Smartphone,
  Star,
  Sun,
  Trash2,
} from "lucide-react";
import {
  commitConfigToGitHub,
  getGitHubActionsUrl,
  getGitHubEditUrl,
  getSessionGitHubToken,
  setSessionGitHubToken,
} from "../services/githubSync";
import type {
  HealthPayload,
  LangMode,
  PreferencesConfig,
  SourceConfig,
  ThemeMode,
  TopicConfig,
} from "../types";
import {
  EVENT_LABELS,
  formatKstDateTime,
  getCountryMeta,
  HEALTH_STATUS_META,
  SOURCE_TYPE_LABELS,
} from "../utils/format";

interface SettingsTabProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  globalLang: LangMode;
  onChangeGlobalLang: (mode: LangMode) => void;
  showBeta: boolean;
  onToggleShowBeta: () => void;
  preferences: PreferencesConfig;
  hasLocalChanges: boolean;
  topics: TopicConfig[];
  sources: SourceConfig[];
  health: HealthPayload | null;
  onToggleTopic: (topicId: string) => void;
  onToggleSourceEnabled: (sourceId: string, allSourceIds: string[]) => void;
  onTogglePreferredSource: (sourceId: string) => void;
  onToggleMonitoringType: (eventKey: string) => void;
  exportPreferencesYaml: () => string;
  importPreferencesText: (raw: string) => { ok: boolean; error?: string };
  resetLocalChanges: () => void;
  exportInstalledJson: () => string;
  importInstalledJson: (raw: string) => { ok: boolean; error?: string };
  clearInstalledAll: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsTab({
  theme,
  onChangeTheme,
  globalLang,
  onChangeGlobalLang,
  showBeta,
  onToggleShowBeta,
  preferences,
  hasLocalChanges,
  topics,
  sources,
  health,
  onToggleTopic,
  onToggleSourceEnabled,
  onTogglePreferredSource,
  onToggleMonitoringType,
  exportPreferencesYaml,
  importPreferencesText,
  resetLocalChanges,
  exportInstalledJson,
  importInstalledJson,
  clearInstalledAll,
  onNotify,
}: SettingsTabProps) {
  const [patToken, setPatToken] = useState<string>(() => getSessionGitHubToken());
  const [syncing, setSyncing] = useState(false);
  const [lastCommitUrl, setLastCommitUrl] = useState<string | null>(null);
  const [prefsBoxText, setPrefsBoxText] = useState("");
  const [showPrefsBox, setShowPrefsBox] = useState(false);
  const [installedBoxText, setInstalledBoxText] = useState("");
  const [showInstalledBox, setShowInstalledBox] = useState(false);

  const allSourceIds = sources.map((s) => s.id);
  const effectiveEnabledSources =
    preferences.enabled_sources.length > 0
      ? preferences.enabled_sources
      : allSourceIds;

  const handleCopyPrefsYaml = async () => {
    const yamlText = exportPreferencesYaml();
    try {
      await navigator.clipboard.writeText(yamlText);
      onNotify("preferences.yaml 내용이 클립보드에 복사되었습니다.");
    } catch {
      setPrefsBoxText(yamlText);
      setShowPrefsBox(true);
      onNotify("아래 입력창에 preferences.yaml을 표시했습니다.");
    }
  };

  const handleImportPrefs = () => {
    const res = importPreferencesText(prefsBoxText);
    if (res.ok) {
      setShowPrefsBox(false);
      setPrefsBoxText("");
      onNotify("모니터링 설정이 로컬에 적용되었습니다. 원격 반영 시 GitHub 동기화를 실행하세요.");
    } else {
      onNotify(res.error || "설정 가져오기에 실패했습니다.");
    }
  };

  const handleDirectGitHubSync = async () => {
    setSyncing(true);
    setSessionGitHubToken(patToken);
    const yamlContent = exportPreferencesYaml();
    const res = await commitConfigToGitHub(
      patToken,
      "config/preferences.yaml",
      yamlContent,
      "chore(config): update personalization preferences from Gadget Radar PWA"
    );
    setSyncing(false);
    if (res.ok) {
      setLastCommitUrl(res.commitUrl ?? null);
      resetLocalChanges();
      onNotify("GitHub에 저장 완료! Actions 수집·배포가 자동 시작됩니다.");
    } else {
      onNotify(res.error || "GitHub 저장 실패");
    }
  };

  return (
    <section className="space-y-4">
      {/* Hybrid Storage Status & Remote Sync Panel (Spec Section 5.3 / 5.4) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              설정 동기화 (Local vs Remote Collector)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              웹 앱에서 바꾼 설정은 화면에 즉시 반영(Local)되며, GitHub에 저장해야 매일 아침 자동 수집기(Remote)에 반영됩니다.
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              hasLocalChanges
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {hasLocalChanges ? "Local 변경 대기 중" : "Remote와 동기화됨"}
          </span>
        </div>

        {/* Tier 1: Export / Import / GitHub Web Edit */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyPrefsYaml}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5" />
            YAML 내보내기
          </button>
          <button
            type="button"
            onClick={() => setShowPrefsBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            YAML/JSON 가져오기
          </button>
          <a
            href={getGitHubEditUrl("config/preferences.yaml")}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-sky-600 dark:border-slate-700 dark:text-sky-400"
          >
            GitHub 편집 열기
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {hasLocalChanges && (
            <button
              type="button"
              onClick={() => {
                resetLocalChanges();
                onNotify("로컬 미반영 변경사항을 원격 기준으로 되돌렸습니다.");
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              로컬 초기화
            </button>
          )}
        </div>

        {showPrefsBox && (
          <div className="space-y-2">
            <textarea
              rows={6}
              value={prefsBoxText}
              onChange={(e) => setPrefsBoxText(e.target.value)}
              placeholder="preferences.yaml 또는 JSON 붙여넣기..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={handleImportPrefs}
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white"
            >
              스키마 검증 후 적용
            </button>
          </div>
        )}

        {/* Tier 2: Direct Authenticated GitHub API Commit (Session-only PAT — NEVER LocalStorage!) */}
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800 dark:text-sky-200">
            <KeyRound className="h-3.5 w-3.5" />
            GitHub API 직접 저장 (단일 사용자 세션 인증)
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            <code>stans184/gadget-radar</code> 저장소 <code>Contents: Read & Write</code> 권한의 Fine-grained PAT를 입력하면 앱에서 바로 커밋합니다.{" "}
            <strong>토큰은 LocalStorage에 영구 저장되지 않고 현재 세션 메모리에서만 유지됩니다.</strong>
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={patToken}
              onChange={(e) => {
                setPatToken(e.target.value);
                setSessionGitHubToken(e.target.value);
              }}
              placeholder="github_pat_... (세션 전용)"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="button"
              disabled={syncing || !patToken.trim()}
              onClick={handleDirectGitHubSync}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {syncing ? "저장 중..." : "GitHub 저장"}
            </button>
          </div>
          {lastCommitUrl && (
            <div className="flex items-center gap-3 text-[11px] text-emerald-700 dark:text-emerald-300">
              <a href={lastCommitUrl} target="_blank" rel="noreferrer" className="underline">
                커밋 확인
              </a>
              <a href={getGitHubActionsUrl()} target="_blank" rel="noreferrer" className="underline">
                Actions 배포 진행 보기 →
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Watched Technologies (Section 4.4) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          관심 기술 워치리스트 ({preferences.watched_topics.length}/{topics.length})
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {topics.map((t) => {
            const active = preferences.watched_topics.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onToggleTopic(t.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-violet-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {t.name_ko || t.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Event Preferences (Section 4.1) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          관심 정보 유형 (Event Preferences)
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {Object.entries(EVENT_LABELS).map(([key, label]) => {
            const enabled = preferences.monitoring_types[key] ?? true;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onToggleMonitoringType(key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  enabled
                    ? "bg-sky-600/15 text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-300"
                    : "bg-slate-100 text-slate-400 line-through dark:bg-slate-800"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Information Source Management (Section 6.8) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            정보 출처 관리 ({sources.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            선호(★)는 신뢰도 점수에 영향 없음
          </span>
        </div>
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {sources.map((src) => {
            const enabled = effectiveEnabledSources.includes(src.id);
            const preferred = (preferences.preferred_sources ?? []).includes(src.id);
            return (
              <div
                key={src.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <span>{getCountryMeta(src.country).flag}</span>
                    <span className="truncate">{src.name}</span>
                    <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                      {SOURCE_TYPE_LABELS[src.source_type]} · {src.default_reliability}
                    </span>
                  </div>
                  {src.notes && (
                    <div className="mt-0.5 truncate text-[10px] text-slate-500">
                      {src.notes}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTogglePreferredSource(src.id)}
                    title="선호 출처 즐겨찾기"
                    className={`rounded-lg p-1 ${
                      preferred ? "text-amber-500" : "text-slate-400"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${preferred ? "fill-current" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSourceEnabled(src.id, allSourceIds)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                      enabled
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-200 text-slate-500 dark:bg-slate-800"
                    }`}
                  >
                    {enabled ? "활성" : "꺼짐"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Appearance & Display Preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            화면 테마
          </h3>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {(
              [
                { id: "system", label: "시스템", Icon: Monitor },
                { id: "light", label: "라이트", Icon: Sun },
                { id: "dark", label: "다크", Icon: Moon },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTheme(id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                  theme === id
                    ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onChangeGlobalLang("ko")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
              globalLang === "ko"
                ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
            한국어 번역 우선
          </button>
          <button
            type="button"
            onClick={() => onChangeGlobalLang("original")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
              globalLang === "original"
                ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            해외 원문 우선
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3.5 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <FlaskConical className="h-4 w-4 text-violet-500" />
            Beta / RC 채널 함께 표시
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showBeta}
            onClick={onToggleShowBeta}
            className={`relative inline-flex h-6 w-11 rounded-full transition ${
              showBeta ? "bg-violet-600" : "bg-slate-300 dark:bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition ${
                showBeta ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Installed Versions Backup/Restore */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          설치 버전 기록 백업 / 복원 (LocalStorage)
        </h3>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              const raw = exportInstalledJson();
              try {
                await navigator.clipboard.writeText(raw);
                onNotify("설치 버전 JSON이 클립보드에 복사되었습니다.");
              } catch {
                setInstalledBoxText(raw);
                setShowInstalledBox(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5" />
            백업 복사
          </button>
          <button
            type="button"
            onClick={() => setShowInstalledBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            JSON 복원
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("설치 버전 기록을 모두 초기화할까요?")) {
                clearInstalledAll();
                onNotify("설치 버전 기록을 초기화했습니다.");
              }
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            초기화
          </button>
        </div>
        {showInstalledBox && (
          <div className="mt-3 space-y-2">
            <textarea
              rows={4}
              value={installedBoxText}
              onChange={(e) => setInstalledBoxText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => {
                const res = importInstalledJson(installedBoxText);
                if (res.ok) {
                  setShowInstalledBox(false);
                  onNotify("설치 버전이 복원되었습니다.");
                } else {
                  onNotify(res.error || "복원 실패");
                }
              }}
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white"
            >
              복원 적용
            </button>
          </div>
        )}
      </div>

      {/* Separated Source Health Dashboard (Stable, Beta, News, Translation, Pipeline) */}
      {health && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                수집기 헬스 대시보드 (Source Health)
              </h3>
              <p className="text-[11px] text-slate-500">
                갱신: {formatKstDateTime(health.updated_at)} · 번역{" "}
                {health.translation.status} (캐시 히트 {health.translation.cache_hits})
              </p>
            </div>
            <span
              className={`text-xs font-bold ${
                HEALTH_STATUS_META[health.pipeline.status]?.className || ""
              }`}
            >
              파이프라인 {HEALTH_STATUS_META[health.pipeline.status]?.label}
            </span>
          </div>

          {(
            [
              { title: "정식 펌웨어 수집", list: health.firmware_stable },
              { title: "베타 펌웨어 수집 (독립 추적)", list: health.firmware_beta },
              { title: "뉴스·공식·네이버 출처", list: health.news_sources },
            ] as const
          ).map((group) => (
            <div key={group.title} className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {group.title} ({group.list.length})
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {group.list.map((h) => {
                  const meta = HEALTH_STATUS_META[h.status] || HEALTH_STATUS_META.unknown;
                  const ok = h.status === "healthy" || h.status === "ok";
                  return (
                    <div
                      key={h.id}
                      className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {h.name}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          <span className={meta.className}>{meta.label}</span>
                          {h.collected_count > 0 && ` · ${h.collected_count}건`}
                          {h.response_time_ms ? ` · ${h.response_time_ms}ms` : ""}
                        </div>
                        {h.error_message && !ok && (
                          <div className="mt-0.5 line-clamp-2 text-[10px] text-rose-600 dark:text-rose-400">
                            {h.error_message}
                          </div>
                        )}
                      </div>
                      {ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PWA Install Tip */}
      <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4 text-xs text-sky-900 dark:text-sky-200">
        <div className="flex items-center gap-1.5 font-bold">
          <Smartphone className="h-4 w-4" />
          Gadget Radar v2.0 · 홈 화면 PWA 설치 안내
        </div>
        <p className="mt-1 opacity-90">
          Safari(공유 → 홈 화면에 추가) 또는 Chrome/삼성 인터넷(메뉴 → 앱 설치)으로 등록하면 오프라인 캐시와 함께 모바일 앱처럼 사용할 수 있습니다.
        </p>
      </div>
    </section>
  );
}
