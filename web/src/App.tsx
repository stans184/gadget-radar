import { useCallback, useEffect, useMemo, useState } from "react";
import yaml from "js-yaml";
import {
  Globe2,
  Home,
  Languages,
  Layers,
  Monitor,
  Moon,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sun,
} from "lucide-react";
import { ArticleBrokerModal } from "./components/ArticleBrokerModal";
import { DevicesTab } from "./components/DevicesTab";
import { HomeTab } from "./components/HomeTab";
import { IssuesTab } from "./components/IssuesTab";
import { NewsTab } from "./components/NewsTab";
import { SettingsTab } from "./components/SettingsTab";
import { useInstalledVersions } from "./hooks/useInstalledVersions";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { usePreferences, validatePreferencesObject } from "./hooks/usePreferences";
import { useReadingState } from "./hooks/useReadingState";
import { useTheme } from "./hooks/useTheme";
import type {
  ActiveTab,
  BriefingPayload,
  HealthPayload,
  IssuesPayload,
  LangMode,
  NewsItem,
  NewsPayload,
  PreferencesConfig,
  SourceConfig,
  StatePayload,
  TopicConfig,
} from "./types";
import { getDeviceStatus } from "./utils/format";

export default function App() {
  const { theme, setTheme, cycleTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const { installed, setDeviceVersion, exportJson, importJson, clearAll } =
    useInstalledVersions();
  const {
    readIds,
    bookmarkedIds,
    manualClips,
    markRead,
    toggleRead,
    toggleBookmark,
    addManualClip,
    removeManualClip,
  } = useReadingState();

  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [brokerArticle, setBrokerArticle] = useState<NewsItem | null>(null);
  const [globalLang, setGlobalLang] = useState<LangMode>(() => {
    const saved = localStorage.getItem("gfr_lang");
    return saved === "original" ? "original" : "ko";
  });
  const [showBeta, setShowBeta] = useState<boolean>(() => {
    const saved = localStorage.getItem("gfr_show_beta");
    return saved !== "false";
  });

  const [stateData, setStateData] = useState<StatePayload | null>(null);
  const [newsData, setNewsData] = useState<NewsPayload | null>(null);
  const [issuesData, setIssuesData] = useState<IssuesPayload | null>(null);
  const [briefingData, setBriefingData] = useState<BriefingPayload | null>(null);
  const [healthData, setHealthData] = useState<HealthPayload | null>(null);
  const [remotePrefs, setRemotePrefs] = useState<PreferencesConfig | null>(null);
  const [topics, setTopics] = useState<TopicConfig[]>([]);
  const [sources, setSources] = useState<SourceConfig[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [servedFromOfflineCache, setServedFromOfflineCache] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const prefsApi = usePreferences(remotePrefs);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    localStorage.setItem("gfr_lang", globalLang);
  }, [globalLang]);

  useEffect(() => {
    localStorage.setItem("gfr_show_beta", String(showBeta));
  }, [showBeta]);

  const fetchSnapshots = useCallback(
    async (isManual = false) => {
      setLoading(true);
      setLoadError(null);
      const q = isManual ? `?t=${Date.now()}` : "";
      try {
        const [stRes, nwRes, issRes, brRes, hlRes, prefRes, topRes, srcRes] =
          await Promise.all([
            fetch(`./data/state.json${q}`),
            fetch(`./data/news.json${q}`),
            fetch(`./data/issues.json${q}`),
            fetch(`./data/briefing.json${q}`),
            fetch(`./data/health.json${q}`),
            fetch(`./config/preferences.yaml${q}`),
            fetch(`./config/topics.yaml${q}`),
            fetch(`./config/sources.yaml${q}`),
          ]);

        if (!stRes.ok) {
          throw new Error(`state.json 로드 실패 (${stRes.status})`);
        }
        setServedFromOfflineCache(
          stRes.headers.get("X-Gadget-Radar-Cache") === "offline-fallback"
        );
        setStateData(await stRes.json());
        if (nwRes.ok) setNewsData(await nwRes.json());
        if (issRes.ok) setIssuesData(await issRes.json());
        if (brRes.ok) setBriefingData(await brRes.json());
        if (hlRes.ok) setHealthData(await hlRes.json());

        if (prefRes.ok) {
          const parsed = yaml.load(await prefRes.text());
          const checked = validatePreferencesObject(parsed);
          if (checked.ok) setRemotePrefs(checked.data);
        }
        if (topRes.ok) {
          const tParsed = yaml.load(await topRes.text()) as {
            topics?: TopicConfig[];
          };
          if (Array.isArray(tParsed?.topics)) setTopics(tParsed.topics);
        }
        if (srcRes.ok) {
          const sParsed = yaml.load(await srcRes.text()) as {
            sources?: SourceConfig[];
          };
          if (Array.isArray(sParsed?.sources)) setSources(sParsed.sources);
        }

        if (isManual) showToast("최신 배포 스냅샷을 다시 불러왔습니다.");
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : "데이터를 불러오지 못했습니다."
        );
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchSnapshots(false);
  }, [fetchSnapshots]);

  const devices = stateData?.devices ?? [];
  const articles = newsData?.items ?? [];
  const issues = issuesData?.issues ?? [];

  const isDataStale = useMemo(() => {
    if (!stateData?.updated_at) return false;
    const ageMs = Date.now() - Date.parse(stateData.updated_at);
    return !Number.isNaN(ageMs) && ageMs > 30 * 60 * 60 * 1000;
  }, [stateData?.updated_at]);

  const pendingUpdateCount = useMemo(
    () =>
      devices.filter(
        (d) =>
          prefsApi.preferences.owned_devices.includes(d.id) &&
          getDeviceStatus(d, installed, showBeta) === "needs_update"
      ).length,
    [devices, prefsApi.preferences.owned_devices, installed, showBeta]
  );

  const warningCount = briefingData?.warnings?.length ?? 0;

  const handleOpenArticle = useCallback(
    (item: NewsItem) => {
      markRead(item.id);
      setBrokerArticle(item);
    },
    [markRead]
  );

  const brokerRelatedIssue = useMemo(() => {
    if (!brokerArticle?.cluster_id) return null;
    return issues.find((i) => i.id === brokerArticle.cluster_id) ?? null;
  }, [brokerArticle, issues]);

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const themeLabel =
    theme === "light" ? "라이트" : theme === "dark" ? "다크" : "시스템";

  const navItems = [
    { id: "home" as const, label: "홈", Icon: Home, badge: 0 },
    { id: "devices" as const, label: "기기", Icon: Smartphone, badge: pendingUpdateCount },
    { id: "news" as const, label: "뉴스", Icon: Globe2, badge: 0 },
    { id: "issues" as const, label: "이슈", Icon: Layers, badge: 0 },
    { id: "settings" as const, label: "설정", Icon: SlidersHorizontal, badge: warningCount },
  ];

  return (
    <div className="min-h-dvh pb-24 sm:pb-10">
      {/* Sticky Top Header */}
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-base">
                Gadget Radar
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                개인 맞춤형 IT · 펌웨어 · 루머 레이더
              </p>
            </div>
          </button>

          {/* Desktop 5-Tab Navigation */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900 sm:flex">
            {navItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {tab.label}
                {tab.badge > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Quick Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setGlobalLang((prev) => (prev === "ko" ? "original" : "ko"))
              }
              title="한국어 번역 / 원문 전환"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              <Languages className="h-3.5 w-3.5 text-sky-500" />
              <span>{globalLang === "ko" ? "한" : "원문"}</span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              title={`테마 전환 (현재: ${themeLabel})`}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-800 dark:bg-slate-900"
            >
              <ThemeIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => fetchSnapshots(true)}
              disabled={loading}
              title="최신 배포 스냅샷 다시 조회"
              aria-label="배포 데이터 새로고침"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto max-w-5xl px-4 pt-4">
        {loadError && (
          <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
            데이터 로드 오류: {loadError}
          </div>
        )}

        {activeTab === "home" && (
          <HomeTab
            briefing={briefingData}
            devices={devices}
            articles={articles}
            issues={issues}
            installedMap={installed}
            globalLang={globalLang}
            showBeta={showBeta}
            isOffline={!isOnline}
            servedFromOfflineCache={servedFromOfflineCache}
            isDataStale={isDataStale}
            updatedAt={stateData?.updated_at ?? null}
            onNavigateTab={setActiveTab}
            onSelectDevice={(id) => {
              setSelectedDeviceId(id);
              setActiveTab("devices");
            }}
            onOpenArticle={handleOpenArticle}
          />
        )}

        {activeTab === "devices" && (
          <DevicesTab
            devices={devices}
            preferences={prefsApi.preferences}
            articles={articles}
            issues={issues}
            installedMap={installed}
            globalLang={globalLang}
            showBeta={showBeta}
            onToggleBeta={() => setShowBeta((v) => !v)}
            onUpdateInstalled={(id, ver) => {
              setDeviceVersion(id, ver);
              showToast(ver ? `설치 버전 ${ver} 기록 완료` : "설치 버전 기록 삭제");
            }}
            onChangeLifecycle={(id, lc) => {
              prefsApi.setProductLifecycle(id, lc);
              showToast("제품 상태 변경 (Local 반영 — 원격 동기화는 설정 탭)");
            }}
            onAddCustomProduct={(cp) => {
              prefsApi.addCustomProduct(cp);
              showToast(`'${cp.name}' 등록 완료 (Local 반영)`);
            }}
            onRemoveCustomProduct={(id) => {
              prefsApi.removeCustomProduct(id);
              showToast("사용자 정의 제품 삭제 완료");
            }}
            initialDetailDeviceId={selectedDeviceId}
            onClearInitialDetail={() => setSelectedDeviceId(null)}
            onOpenArticle={handleOpenArticle}
          />
        )}

        {activeTab === "news" && (
          <NewsTab
            articles={articles}
            manualClips={manualClips}
            devices={devices}
            readIds={readIds}
            bookmarkedIds={bookmarkedIds}
            globalLang={globalLang}
            onToggleGlobalLang={() =>
              setGlobalLang((prev) => (prev === "ko" ? "original" : "ko"))
            }
            onOpenArticle={handleOpenArticle}
            onToggleRead={toggleRead}
            onToggleBookmark={toggleBookmark}
            onAddManualClip={(clip) => {
              addManualClip(clip);
              showToast("수동 클리핑이 저장되었습니다.");
            }}
            onRemoveManualClip={(id) => {
              removeManualClip(id);
              showToast("수동 클리핑이 삭제되었습니다.");
            }}
          />
        )}

        {activeTab === "issues" && (
          <IssuesTab
            issues={issues}
            articles={articles}
            devices={devices}
            preferences={prefsApi.preferences}
            globalLang={globalLang}
            onOpenArticle={handleOpenArticle}
          />
        )}

        {activeTab === "settings" && (
          <SettingsTab
            theme={theme}
            onChangeTheme={setTheme}
            globalLang={globalLang}
            onChangeGlobalLang={setGlobalLang}
            showBeta={showBeta}
            onToggleShowBeta={() => setShowBeta((v) => !v)}
            preferences={prefsApi.preferences}
            hasLocalChanges={prefsApi.hasLocalChanges}
            topics={topics}
            sources={sources}
            health={healthData}
            onToggleTopic={prefsApi.toggleTopic}
            onToggleSourceEnabled={prefsApi.toggleSourceEnabled}
            onTogglePreferredSource={prefsApi.togglePreferredSource}
            onToggleMonitoringType={prefsApi.toggleMonitoringType}
            exportPreferencesYaml={prefsApi.exportPreferencesYaml}
            importPreferencesText={prefsApi.importPreferencesText}
            resetLocalChanges={prefsApi.resetLocalChanges}
            exportInstalledJson={exportJson}
            importInstalledJson={importJson}
            clearInstalledAll={clearAll}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="하단 내비게이션"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/90 backdrop-blur-lg dark:border-slate-800/90 dark:bg-slate-950/90 sm:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-semibold transition ${
                  active
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                      {badge}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Korean Translation Broker Page Modal */}
      <ArticleBrokerModal
        article={brokerArticle}
        relatedIssue={brokerRelatedIssue}
        globalLang={globalLang}
        isBookmarked={
          brokerArticle ? bookmarkedIds.includes(brokerArticle.id) : false
        }
        onClose={() => setBrokerArticle(null)}
        onToggleBookmark={toggleBookmark}
        onNotify={showToast}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-center text-xs font-medium text-white shadow-lg dark:bg-white dark:text-slate-900 sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
