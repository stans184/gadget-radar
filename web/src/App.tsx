import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlaskConical,
  Globe2,
  Languages,
  Monitor,
  Moon,
  Radar,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { BriefingHeader } from "./components/BriefingHeader";
import { DeviceCard } from "./components/DeviceCard";
import { NewsTab } from "./components/NewsTab";
import { SettingsTab } from "./components/SettingsTab";
import { useInstalledVersions } from "./hooks/useInstalledVersions";
import { useTheme } from "./hooks/useTheme";
import type { ActiveTab, LangMode, NewsPayload, StatePayload } from "./types";
import {
  getDeviceStatus,
  isWithinDays,
  sortDevicesActionFirst,
} from "./utils/format";

type OwnershipFilter = "all" | "owned" | "pending" | "examples";

export default function App() {
  const { theme, setTheme, cycleTheme } = useTheme();
  const { installed, setDeviceVersion, exportJson, importJson, clearAll } =
    useInstalledVersions();

  const [activeTab, setActiveTab] = useState<ActiveTab>("firmware");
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  useEffect(() => {
    localStorage.setItem("gfr_lang", globalLang);
  }, [globalLang]);

  useEffect(() => {
    localStorage.setItem("gfr_show_beta", String(showBeta));
  }, [showBeta]);

  const fetchData = useCallback(async (isManual = false) => {
    setLoading(true);
    setLoadError(null);
    const cacheBust = isManual ? `?t=${Date.now()}` : "";
    try {
      const [stateRes, newsRes] = await Promise.all([
        fetch(`./data/state.json${cacheBust}`),
        fetch(`./data/news.json${cacheBust}`),
      ]);
      if (!stateRes.ok) {
        throw new Error(`state.json 로드 실패 (${stateRes.status})`);
      }
      const sJson: StatePayload = await stateRes.json();
      setStateData(sJson);
      if (newsRes.ok) {
        const nJson: NewsPayload = await newsRes.json();
        setNewsData(nJson);
      }
      if (isManual) showToast("최신 수집 데이터를 다시 불러왔습니다.");
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "데이터를 불러오지 못했습니다."
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  const devices = stateData?.devices ?? [];

  const sortedDevices = useMemo(
    () => sortDevicesActionFirst(devices, installed, showBeta),
    [devices, installed, showBeta]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const d of devices) set.add(d.category);
    return Array.from(set);
  }, [devices]);

  const metrics = useMemo(() => {
    let pending = 0;
    let recent7d = 0;
    let errors = 0;
    for (const d of devices) {
      const status = getDeviceStatus(d, installed, showBeta);
      if (status === "needs_update") pending += 1;
      if (d.health?.status === "error") errors += 1;
      if (
        isWithinDays(d.published_at, 7) ||
        (showBeta && isWithinDays(d.beta?.published_at, 7))
      ) {
        recent7d += 1;
      }
    }
    return { pending, recent7d, errors };
  }, [devices, installed, showBeta]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedDevices.filter((d) => {
      if (ownershipFilter === "owned" && !d.owned) return false;
      if (ownershipFilter === "examples" && d.owned) return false;
      if (
        ownershipFilter === "pending" &&
        getDeviceStatus(d, installed, showBeta) !== "needs_update"
      ) {
        return false;
      }
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${d.name} ${d.subtitle} ${d.category} ${d.latest_version ?? ""} ${d.beta?.version ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    sortedDevices,
    ownershipFilter,
    categoryFilter,
    searchQuery,
    installed,
    showBeta,
  ]);

  const handleUpdateInstalled = useCallback(
    (deviceId: string, version: string) => {
      setDeviceVersion(deviceId, version);
      const dev = devices.find((d) => d.id === deviceId);
      if (version.trim()) {
        showToast(`${dev?.name ?? deviceId} → ${version} 기록 완료`);
      } else {
        showToast(`${dev?.name ?? deviceId} 버전 기록 삭제`);
      }
    },
    [devices, setDeviceVersion, showToast]
  );

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const themeLabel =
    theme === "light" ? "라이트" : theme === "dark" ? "다크" : "시스템";

  return (
    <div className="min-h-dvh pb-24 sm:pb-10">
      {/* Sticky Top Header */}
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-base">
                Gadget Radar
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                펌웨어 · 베타 · 글로벌 루머
              </p>
            </div>
          </div>

          {/* Desktop Navigation Pills */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900 sm:flex">
            {(
              [
                { id: "firmware", label: "펌웨어", badge: metrics.pending },
                { id: "news", label: "뉴스·루머", badge: 0 },
                { id: "settings", label: "설정·상태", badge: metrics.errors },
              ] as const
            ).map((tab) => (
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
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Header Quick Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setGlobalLang((prev) => (prev === "ko" ? "original" : "ko"))
              }
              title="한국어 번역 / 원문 전환"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <Languages className="h-3.5 w-3.5 text-sky-500" />
              <span>{globalLang === "ko" ? "한" : "원문"}</span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              title={`테마 전환 (현재: ${themeLabel})`}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ThemeIcon className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">{themeLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={loading}
              aria-label="새로고침"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        {loadError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
            데이터 로드 오류: {loadError}
          </div>
        )}

        <BriefingHeader
          pendingCount={metrics.pending}
          recent7dCount={metrics.recent7d}
          newsCount={newsData?.total_items ?? 0}
          errorCount={metrics.errors}
          updatedAt={stateData?.updated_at ?? null}
          onClickPending={() => {
            setActiveTab("firmware");
            setOwnershipFilter(metrics.pending > 0 ? "pending" : "all");
          }}
          onClickNews={() => setActiveTab("news")}
          onClickHealth={() => setActiveTab("settings")}
        />

        {activeTab === "firmware" && (
          <section className="space-y-3.5">
            {/* Search & Beta Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="기기명, 버전 검색..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowBeta((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition active:scale-95 ${
                  showBeta
                    ? "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                    : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Beta
              </button>
            </div>

            {/* Ownership / Status Filter Row */}
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {(
                [
                  { id: "all", label: `전체 (${devices.length})` },
                  {
                    id: "owned",
                    label: `내 기기 (${devices.filter((d) => d.owned).length})`,
                  },
                  { id: "pending", label: `업데이트 필요 (${metrics.pending})` },
                  {
                    id: "examples",
                    label: `예시 트래킹 (${devices.filter((d) => !d.owned).length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOwnershipFilter(f.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    ownershipFilter === f.id
                      ? "bg-sky-600 text-white shadow-sm"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Category Chips */}
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  categoryFilter === "ALL"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                }`}
              >
                모든 카테고리
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    categoryFilter === cat
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Device Cards */}
            {loading && devices.length === 0 ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"
                  />
                ))}
              </div>
            ) : filteredDevices.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                조건에 맞는 기기가 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredDevices.map((device) => (
                  <DeviceCard
                    key={device.id}
                    device={device}
                    installedMap={installed}
                    globalLang={globalLang}
                    showBeta={showBeta}
                    onUpdateInstalled={handleUpdateInstalled}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "news" && (
          <NewsTab
            news={newsData}
            globalLang={globalLang}
            onToggleGlobalLang={() =>
              setGlobalLang((prev) => (prev === "ko" ? "original" : "ko"))
            }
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
            state={stateData}
            news={newsData}
            exportJson={exportJson}
            importJson={importJson}
            clearAll={clearAll}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="하단 내비게이션"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/90 backdrop-blur-lg dark:border-slate-800/90 dark:bg-slate-950/90 sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {(
            [
              {
                id: "firmware",
                label: "펌웨어",
                Icon: Radar,
                badge: metrics.pending,
              },
              {
                id: "news",
                label: "뉴스·루머",
                Icon: Globe2,
                badge: 0,
              },
              {
                id: "settings",
                label: "설정·상태",
                Icon: SlidersHorizontal,
                badge: metrics.errors,
              },
            ] as const
          ).map(({ id, label, Icon, badge }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition ${
                  active
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-white dark:text-slate-900 sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
