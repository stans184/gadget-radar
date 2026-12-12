import { useMemo, useState } from "react";
import {
  ExternalLink,
  FlaskConical,
  Plus,
  Search,
  X,
} from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import type {
  CustomProduct,
  DeviceRecord,
  InstalledVersionsMap,
  IssueRecord,
  LangMode,
  NewsItem,
  PreferencesConfig,
  ProductLifecycle,
} from "../types";
import {
  formatRelativeTime,
  formatShortDate,
  RELIABILITY_META,
  sortDevicesActionFirst,
} from "../utils/format";

interface DevicesTabProps {
  devices: DeviceRecord[];
  preferences: PreferencesConfig;
  articles: NewsItem[];
  issues: IssueRecord[];
  installedMap: InstalledVersionsMap;
  globalLang: LangMode;
  showBeta: boolean;
  onToggleBeta: () => void;
  onUpdateInstalled: (deviceId: string, version: string) => void;
  onChangeLifecycle: (deviceId: string, lifecycle: ProductLifecycle) => void;
  onAddCustomProduct: (product: CustomProduct) => void;
  onRemoveCustomProduct: (productId: string) => void;
  initialDetailDeviceId?: string | null;
  onClearInitialDetail?: () => void;
  onOpenArticle: (article: NewsItem) => void;
}

type LifecycleTab = "owned" | "watching" | "archived" | "all";

const PRODUCT_CATEGORIES = [
  "Smartphone",
  "Tablet",
  "Laptop",
  "Desktop",
  "Wearable",
  "Console",
  "Handheld",
  "Audio",
  "Network",
  "Smart Home",
  "Other",
];

export function DevicesTab({
  devices,
  preferences,
  articles,
  issues,
  installedMap,
  globalLang,
  showBeta,
  onToggleBeta,
  onUpdateInstalled,
  onChangeLifecycle,
  onAddCustomProduct,
  onRemoveCustomProduct,
  initialDetailDeviceId,
  onClearInitialDetail,
  onOpenArticle,
}: DevicesTabProps) {
  const [lifecycleTab, setLifecycleTab] = useState<LifecycleTab>("owned");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [detailDevice, setDetailDevice] = useState<DeviceRecord | null>(null);

  // Custom Product Form State
  const [cpManufacturer, setCpManufacturer] = useState("");
  const [cpName, setCpName] = useState("");
  const [cpCategory, setCpCategory] = useState("Smartphone");
  const [cpModel, setCpModel] = useState("");
  const [cpRegion, setCpRegion] = useState("KR");
  const [cpKeywords, setCpKeywords] = useState("");
  const [cpLifecycle, setCpLifecycle] = useState<ProductLifecycle>("watching");

  // Merge catalog devices + user custom_products
  const mergedDevices = useMemo<DeviceRecord[]>(() => {
    const customAsDevices: DeviceRecord[] = preferences.custom_products.map(
      (cp) => ({
        id: cp.id,
        name: cp.name,
        subtitle: [cp.manufacturer, cp.model_number, cp.region]
          .filter(Boolean)
          .join(" · "),
        brand: cp.manufacturer,
        category: cp.category,
        model_number: cp.model_number,
        region: cp.region,
        owned: preferences.owned_devices.includes(cp.id),
        lifecycle: cp.lifecycle,
        firmware_supported: false,
        aliases: [...cp.search_keywords, ...cp.aliases],
        adapter: "unsupported",
        source: "",
        latest_version: null,
        build: null,
        published_at: null,
        release_url: null,
        title: "",
        changelog: "",
        changelog_ko: null,
        is_prerelease: false,
        tags: [],
        history: [],
        beta: null,
        health: {
          status: "unsupported",
          last_checked_at: null,
          last_success_at: null,
          consecutive_failures: 0,
          error: null,
        },
        is_custom: true,
      })
    );
    return [...devices, ...customAsDevices];
  }, [devices, preferences.custom_products, preferences.owned_devices]);

  const getLifecycle = (id: string): ProductLifecycle => {
    if (preferences.owned_devices.includes(id)) return "owned";
    if (preferences.watchlist.includes(id)) return "watching";
    if (preferences.archived_devices.includes(id)) return "archived";
    return "untracked";
  };

  const activeDetail =
    detailDevice ??
    (initialDetailDeviceId
      ? mergedDevices.find((d) => d.id === initialDetailDeviceId) ?? null
      : null);

  const sorted = useMemo(
    () => sortDevicesActionFirst(mergedDevices, installedMap, showBeta),
    [mergedDevices, installedMap, showBeta]
  );

  const categories = useMemo(
    () => Array.from(new Set(mergedDevices.map((d) => d.category))),
    [mergedDevices]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((d) => {
      const lc = getLifecycle(d.id);
      if (lifecycleTab !== "all" && lc !== lifecycleTab) return false;
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
      if (q) {
        const hay = `${d.name} ${d.subtitle} ${d.category} ${d.latest_version ?? ""} ${(d.aliases ?? []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sorted, lifecycleTab, categoryFilter, query, preferences]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpName.trim()) return;
    const slug = cpName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]+/g, "-")
      .replace(/^-|-$/g, "");
    const kwList = cpKeywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    onAddCustomProduct({
      id: `custom-${slug || Date.now().toString(36)}`,
      manufacturer: cpManufacturer.trim() || "Custom",
      name: cpName.trim(),
      category: cpCategory,
      model_number: cpModel.trim() || undefined,
      region: cpRegion.trim() || undefined,
      lifecycle: cpLifecycle,
      search_keywords: kwList.length > 0 ? kwList : [cpName.trim()],
      aliases: [cpName.trim()],
      monitoring_types: [
        "product_announcement",
        "rumor",
        "leak",
        "review",
        "user_issue",
      ],
    });
    setCpManufacturer("");
    setCpName("");
    setCpModel("");
    setCpKeywords("");
    setShowAddModal(false);
    setLifecycleTab(cpLifecycle === "owned" ? "owned" : "watching");
  };

  return (
    <section className="space-y-3.5">
      {/* Search + Beta Toggle + Add Product */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="보유·관심 기기 검색..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={onToggleBeta}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
            showBeta
              ? "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300"
              : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900"
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          Beta
        </button>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
        >
          <Plus className="h-4 w-4" />
          추가
        </button>
      </div>

      {/* Lifecycle Tabs */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {(
          [
            {
              id: "owned",
              label: `보유 기기 (${mergedDevices.filter((d) => getLifecycle(d.id) === "owned").length})`,
            },
            {
              id: "watching",
              label: `관심 제품 (${mergedDevices.filter((d) => getLifecycle(d.id) === "watching").length})`,
            },
            {
              id: "archived",
              label: `보관됨 (${mergedDevices.filter((d) => getLifecycle(d.id) === "archived").length})`,
            },
            { id: "all", label: `전체 카탈로그 (${mergedDevices.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setLifecycleTab(t.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              lifecycleTab === t.id
                ? "bg-sky-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Category Chips */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        <button
          type="button"
          onClick={() => setCategoryFilter("ALL")}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
            categoryFilter === "ALL"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          전체 카테고리
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
              categoryFilter === cat
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Device Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
          해당 조건에 등록된 기기가 없습니다. 상단 <strong>+ 추가</strong> 버튼으로 새 기기나 관심 제품을 등록해보세요.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((dev) => {
            const relNews = articles.filter((a) =>
              (a.product_ids ?? []).includes(dev.id)
            ).length;
            const relIssues = issues.filter((i) =>
              i.product_ids.includes(dev.id)
            ).length;
            return (
              <DeviceCard
                key={dev.id}
                device={dev}
                lifecycle={getLifecycle(dev.id)}
                installedMap={installedMap}
                globalLang={globalLang}
                showBeta={showBeta}
                relatedNewsCount={relNews}
                relatedIssuesCount={relIssues}
                onUpdateInstalled={onUpdateInstalled}
                onChangeLifecycle={onChangeLifecycle}
                onOpenDetail={(d) => setDetailDevice(d)}
                onDeleteCustom={
                  dev.is_custom ? onRemoveCustomProduct : undefined
                }
              />
            );
          })}
        </div>
      )}

      {/* Add Custom Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                새 제품 / 관심 기기 등록 (Custom Product)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              미출시·카탈로그 외 제품은 뉴스·루머·이슈 키워드로 모니터링됩니다. (자동 펌웨어 수집은 검증된 어댑터 등록 시 지원)
            </p>
            <form onSubmit={handleCreateCustom} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">제조사</label>
                  <input
                    required
                    value={cpManufacturer}
                    onChange={(e) => setCpManufacturer(e.target.value)}
                    placeholder="예: Garmin, Apple"
                    className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">카테고리</label>
                  <select
                    value={cpCategory}
                    onChange={(e) => setCpCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">제품명 *</label>
                <input
                  required
                  value={cpName}
                  onChange={(e) => setCpName(e.target.value)}
                  placeholder="예: Garmin Fenix 8, iPhone 18 Pro"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">모델명 (선택)</label>
                  <input
                    value={cpModel}
                    onChange={(e) => setCpModel(e.target.value)}
                    placeholder="SM-F981N"
                    className="w-full rounded-xl border border-slate-300 bg-transparent px-2.5 py-2 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">지역 (선택)</label>
                  <input
                    value={cpRegion}
                    onChange={(e) => setCpRegion(e.target.value)}
                    placeholder="KR / Global"
                    className="w-full rounded-xl border border-slate-300 bg-transparent px-2.5 py-2 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">상태</label>
                  <select
                    value={cpLifecycle}
                    onChange={(e) =>
                      setCpLifecycle(e.target.value as ProductLifecycle)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="watching">관심 제품</option>
                    <option value="owned">보유 기기</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  검색 키워드·별칭 (쉼표 구분)
                </label>
                <input
                  value={cpKeywords}
                  onChange={(e) => setCpKeywords(e.target.value)}
                  placeholder="예: Fenix 8, 가민 피닉스 8"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500"
                >
                  제품 등록
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Detail Drawer / Modal (Firmware + Related News + Related Issues) */}
      {activeDetail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2 sm:items-center">
          <div className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {activeDetail.name}
                </h3>
                <p className="text-xs text-slate-500">{activeDetail.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailDevice(null);
                  onClearInitialDetail?.();
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {activeDetail.firmware_supported !== false && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950/60 space-y-1">
                <div>
                  <strong>최신 정식:</strong>{" "}
                  <span className="font-mono">
                    {activeDetail.latest_version ?? "-"}
                  </span>{" "}
                  ({formatShortDate(activeDetail.published_at)})
                </div>
                {activeDetail.beta && (
                  <div>
                    <strong>최신 베타:</strong>{" "}
                    <span className="font-mono">{activeDetail.beta.version}</span>
                  </div>
                )}
                <div>
                  <strong>내 설치 버전:</strong>{" "}
                  <span className="font-mono">
                    {installedMap[activeDetail.id]?.version || "미입력"}
                  </span>
                </div>
              </div>
            )}

            {/* Related Issues */}
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                관련 이슈 클러스터
              </h4>
              {issues.filter((i) => i.product_ids.includes(activeDetail.id))
                .length === 0 ? (
                <p className="text-xs text-slate-500">감지된 관련 이슈가 없습니다.</p>
              ) : (
                issues
                  .filter((i) => i.product_ids.includes(activeDetail.id))
                  .slice(0, 5)
                  .map((iss) => (
                    <div
                      key={iss.id}
                      className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {globalLang === "ko" && iss.title_ko
                          ? iss.title_ko
                          : iss.title}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        중요도 {iss.importance_score} · 등급 {iss.reliability_grade} ·
                        기사 {iss.article_count}건 (독립 출처{" "}
                        {iss.independent_source_count}곳)
                      </div>
                    </div>
                  ))
              )}
            </div>

            {/* Related News */}
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                관련 뉴스 및 보안 공지
              </h4>
              {articles.filter((a) =>
                (a.product_ids ?? []).includes(activeDetail.id)
              ).length === 0 ? (
                <p className="text-xs text-slate-500">수집된 관련 기사가 없습니다.</p>
              ) : (
                articles
                  .filter((a) => (a.product_ids ?? []).includes(activeDetail.id))
                  .slice(0, 8)
                  .map((art) => {
                    const grade = art.reliability_grade ?? "U";
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => onOpenArticle(art)}
                        className="block w-full rounded-xl border border-slate-200 p-3 text-left text-xs hover:border-sky-400 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-semibold ${RELIABILITY_META[grade].className}`}
                          >
                            {RELIABILITY_META[grade].label}
                          </span>
                          <span className="text-slate-500">
                            {art.source_name || art.source} ·{" "}
                            {formatRelativeTime(art.published_at)}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                          {globalLang === "ko" && art.title_ko
                            ? art.title_ko
                            : art.title}
                          <ExternalLink className="ml-1 inline h-3 w-3 opacity-50" />
                        </div>
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
