import {
  AlertTriangle,
  BellDot,
  ExternalLink,
  Flame,
  ShieldAlert,
  Sparkles,
  WifiOff,
} from "lucide-react";
import type {
  ActiveTab,
  BriefingPayload,
  DeviceRecord,
  InstalledVersionsMap,
  IssueRecord,
  LangMode,
  NewsItem,
} from "../types";
import {
  CONFIDENCE_LABELS,
  EVENT_LABELS,
  formatKstDateTime,
  formatRelativeTime,
  getDeviceStatus,
  RELIABILITY_META,
} from "../utils/format";

interface HomeTabProps {
  briefing: BriefingPayload | null;
  devices: DeviceRecord[];
  articles: NewsItem[];
  issues: IssueRecord[];
  installedMap: InstalledVersionsMap;
  globalLang: LangMode;
  showBeta: boolean;
  isOffline: boolean;
  servedFromOfflineCache: boolean;
  isDataStale: boolean;
  updatedAt: string | null;
  onNavigateTab: (tab: ActiveTab) => void;
  onSelectDevice: (deviceId: string) => void;
  onOpenArticle: (article: NewsItem) => void;
}

export function HomeTab({
  briefing,
  devices,
  articles,
  issues,
  installedMap,
  globalLang,
  showBeta,
  isOffline,
  servedFromOfflineCache,
  isDataStale,
  updatedAt,
  onNavigateTab,
  onSelectDevice,
  onOpenArticle,
}: HomeTabProps) {
  const pendingDevices = devices.filter(
    (d) =>
      d.lifecycle === "owned" &&
      getDeviceStatus(d, installedMap, showBeta) === "needs_update"
  );

  const securityArticles = articles
    .filter((a) =>
      (a.event_types ?? []).some(
        (e) => e === "security_vulnerability" || e === "security_patch"
      )
    )
    .slice(0, 4);

  const topStories = [...articles]
    .filter((a) => (a.importance_score ?? 0) >= 65)
    .sort((a, b) => (b.importance_score ?? 0) - (a.importance_score ?? 0))
    .slice(0, 6);

  const unconfirmedRumors = articles
    .filter(
      (a) =>
        (a.event_types ?? []).some((e) => e === "rumor" || e === "leak") &&
        a.confidence_status === "unconfirmed"
    )
    .sort((a, b) => (b.importance_score ?? 0) - (a.importance_score ?? 0))
    .slice(0, 4);

  const userIssues = issues
    .filter((iss) =>
      iss.event_types.some((e) => e === "user_issue" || e === "known_defect")
    )
    .slice(0, 4);

  const warningCount = briefing?.warnings?.length ?? 0;

  return (
    <div className="space-y-5">
      {/* Offline / Stale Warning Banner */}
      {(isOffline || servedFromOfflineCache || isDataStale) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">
              {isOffline || servedFromOfflineCache
                ? "오프라인 모드 — 마지막 정상 캐시 데이터를 표시 중입니다."
                : "오래된 데이터 경고 (30시간 이상 미갱신)"}
            </div>
            <div className="mt-0.5 opacity-85">
              마지막 수집 시각: {formatKstDateTime(updatedAt)}
            </div>
          </div>
        </div>
      )}

      {/* Top Briefing Header Metrics */}
      <section aria-label="개인화 브리핑 요약" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            오늘의 개인화 브리핑
          </span>
          <span>
            수집 {updatedAt ? `${formatKstDateTime(updatedAt)} (${formatRelativeTime(updatedAt)})` : "-"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateTab("devices")}
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
              pendingDevices.length > 0
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                업데이트 필요
              </span>
              <BellDot className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {pendingDevices.length}
              </span>
              <span className="text-xs text-slate-500">기기</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("news")}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/70"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                보안 업데이트
              </span>
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {briefing?.counts.security_updates ?? securityArticles.length}
              </span>
              <span className="text-xs text-slate-500">건</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("issues")}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/70"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                중요 신규 정보
              </span>
              <Sparkles className="h-4 w-4 text-sky-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {topStories.length}
              </span>
              <span className="text-xs text-slate-500">건</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("settings")}
            className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
              warningCount > 0
                ? "border-orange-500/40 bg-orange-500/10"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                수집 헬스 경고
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  warningCount > 0 ? "text-orange-500" : "text-emerald-500"
                }`}
              />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              {warningCount > 0 ? (
                <>
                  <span className="text-2xl font-bold text-orange-700 dark:text-orange-300">
                    {warningCount}
                  </span>
                  <span className="text-xs text-orange-600 dark:text-orange-400">
                    점검/제한
                  </span>
                </>
              ) : (
                <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  전체 정상
                </span>
              )}
            </div>
          </button>
        </div>
      </section>

      {/* Pending Firmware Spotlight */}
      {pendingDevices.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            업데이트 대기 중인 내 기기
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {pendingDevices.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onSelectDevice(d.id)}
                className="flex items-center justify-between rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-left transition hover:bg-amber-500/15"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {d.name}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-amber-800 dark:text-amber-200">
                    {installedMap[d.id]?.version} → {d.latest_version}
                  </div>
                </div>
                <span className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                  확인
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Top Personalized Stories (Importance + Reliability shown independently) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
            <Flame className="h-4 w-4 text-sky-500" />
            지금 가장 중요한 정보
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab("news")}
            className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
          >
            전체 뉴스 보기
          </button>
        </div>

        {topStories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
            표시할 중요 신규 정보가 없습니다.
          </div>
        ) : (
          <div className="space-y-2.5">
            {topStories.map((item) => {
              const grade = item.reliability_grade ?? "U";
              const relMeta = RELIABILITY_META[grade];
              const confLabel =
                CONFIDENCE_LABELS[item.confidence_status ?? "unknown"];
              const title =
                globalLang === "ko" && item.title_ko ? item.title_ko : item.title;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenArticle(item)}
                  className="block w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-sky-400 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                      중요도 {item.importance_score ?? 0}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-semibold ${relMeta.className}`}
                    >
                      {relMeta.label}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {confLabel}
                    </span>
                    <span className="ml-auto text-slate-400">
                      {item.source_name || item.source} ·{" "}
                      {formatRelativeTime(item.published_at)}
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {title}
                    <ExternalLink className="ml-1 inline h-3.5 w-3.5 opacity-45" />
                  </div>
                  {(item.event_types ?? []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {(item.event_types ?? []).slice(0, 3).map((ev) => (
                        <span
                          key={ev}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {EVENT_LABELS[ev] || ev}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Two-Column Secondary Sections: Unconfirmed Rumors & User Issues */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              주요 미확인 루머 · 조기 신호
            </h3>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              공식 미확인
            </span>
          </div>
          {unconfirmedRumors.length === 0 ? (
            <p className="text-xs text-slate-500">감지된 주요 루머가 없습니다.</p>
          ) : (
            <ul className="space-y-2">
              {unconfirmedRumors.map((r) => (
                <li key={r.id} className="text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenArticle(r)}
                    className="text-left font-medium text-slate-800 hover:text-sky-600 dark:text-slate-200 dark:hover:text-sky-400"
                  >
                    {globalLang === "ko" && r.title_ko ? r.title_ko : r.title}
                  </button>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {r.source_name || r.source} · 등급 {r.reliability_grade}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              주요 사용자 이슈 · 결함 제보
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("issues")}
              className="text-[11px] font-semibold text-sky-600 dark:text-sky-400"
            >
              이슈 탭 →
            </button>
          </div>
          {userIssues.length === 0 ? (
            <p className="text-xs text-slate-500">
              감지된 사용자 이슈 클러스터가 없습니다.
            </p>
          ) : (
            <ul className="space-y-2">
              {userIssues.map((iss) => (
                <li key={iss.id} className="text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateTab("issues")}
                    className="text-left font-medium text-slate-800 hover:text-sky-600 dark:text-slate-200 dark:hover:text-sky-400"
                  >
                    {globalLang === "ko" && iss.title_ko
                      ? iss.title_ko
                      : iss.title}
                  </button>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    기사 {iss.article_count}건 · 독립 출처{" "}
                    {iss.independent_source_count}곳 · 등급{" "}
                    {iss.reliability_grade}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
