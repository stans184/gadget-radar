import { useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  Languages,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  DeviceRecord,
  LangMode,
  ManualClip,
  NewsItem,
  ReliabilityGrade,
} from "../types";
import {
  CONFIDENCE_LABELS,
  EVENT_LABELS,
  formatRelativeTime,
  getCountryMeta,
  hasDistinctKoreanTranslation,
  RELIABILITY_META,
  SOURCE_TYPE_LABELS,
} from "../utils/format";

interface NewsTabProps {
  articles: NewsItem[];
  manualClips: ManualClip[];
  devices: DeviceRecord[];
  readIds: string[];
  bookmarkedIds: string[];
  globalLang: LangMode;
  onToggleGlobalLang: () => void;
  onOpenArticle: (article: NewsItem) => void;
  onToggleRead: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onAddManualClip: (clip: Omit<ManualClip, "id" | "created_at">) => void;
  onRemoveManualClip: (id: string) => void;
}

type ScopeFilter = "personalized" | "all" | "general" | "bookmarked" | "manual";
type SortMode = "importance" | "latest" | "reliability";

const GRADE_RANK: Record<string, number> = { S: 5, A: 4, B: 3, C: 2, D: 1, U: 0 };

const REGION_FILTERS = [
  { id: "ALL", label: "전체 국가" },
  { id: "KR", label: "🇰🇷 한국" },
  { id: "Global", label: "🇺🇸 영미/글로벌" },
  { id: "JP", label: "🇯🇵 일본" },
  { id: "EU", label: "🇩🇪 유럽" },
  { id: "CN", label: "🇨🇳 중국" },
];

export function NewsTab({
  articles,
  manualClips,
  devices,
  readIds,
  bookmarkedIds,
  globalLang,
  onToggleGlobalLang,
  onOpenArticle,
  onToggleRead,
  onToggleBookmark,
  onAddManualClip,
  onRemoveManualClip,
}: NewsTabProps) {
  const [scope, setScope] = useState<ScopeFilter>("personalized");
  const [sortMode, setSortMode] = useState<SortMode>("importance");
  const [region, setRegion] = useState("ALL");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [eventFilter, setEventFilter] = useState("ALL");
  const [productFilter, setProductFilter] = useState("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [query, setQuery] = useState("");
  const [cardLangOverrides, setCardLangOverrides] = useState<
    Record<string, LangMode>
  >({});

  // Manual Clipping Modal state
  const [showClipModal, setShowClipModal] = useState(false);
  const [clipUrl, setClipUrl] = useState("");
  const [clipTitle, setClipTitle] = useState("");
  const [clipSource, setClipSource] = useState("네이버 카페 / 수동 클리핑");
  const [clipNote, setClipNote] = useState("");
  const [clipProduct, setClipProduct] = useState("");
  const [clipEvent, setClipEvent] = useState("user_issue");

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const bookmarkSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const manualAsNews = useMemo<NewsItem[]>(
    () =>
      manualClips.map((c) => ({
        id: c.id,
        title: c.title,
        title_ko: c.title,
        summary: c.note,
        summary_ko: c.note,
        url: c.url,
        source: c.source_name,
        source_name: c.source_name,
        source_id: "manual-clipping",
        source_type: "manual",
        country: "KR",
        lang: "ko",
        published_at: c.created_at,
        matched_keywords: ["수동 클리핑"],
        product_ids: c.product_ids,
        event_types: [c.event_type],
        is_personalized: true,
        reliability_grade: "U",
        reliability_reason: "사용자가 직접 등록한 수동 클리핑 정보 (Manual Source)",
        confidence_status: "unknown",
        importance_score: 70,
        is_manual: true,
        note: c.note,
      })),
    [manualClips]
  );

  const combined = useMemo(
    () => [...manualAsNews, ...articles],
    [manualAsNews, articles]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = combined.filter((item) => {
      if (scope === "personalized" && !item.is_personalized) return false;
      if (scope === "general" && item.is_personalized) return false;
      if (scope === "bookmarked" && !bookmarkSet.has(item.id)) return false;
      if (scope === "manual" && !item.is_manual) return false;

      if (unreadOnly && readSet.has(item.id)) return false;
      if (region !== "ALL" && getCountryMeta(item.country).region !== region)
        return false;
      if (
        sourceTypeFilter !== "ALL" &&
        (item.source_type ?? "professional_media") !== sourceTypeFilter
      )
        return false;
      if (
        gradeFilter !== "ALL" &&
        (item.reliability_grade ?? "U") !== gradeFilter
      )
        return false;
      if (
        eventFilter !== "ALL" &&
        !(item.event_types ?? []).includes(eventFilter)
      )
        return false;
      if (
        productFilter !== "ALL" &&
        !(item.product_ids ?? []).includes(productFilter)
      )
        return false;

      if (q) {
        const hay = [
          item.title,
          item.title_ko,
          item.summary,
          item.summary_ko,
          item.source_name || item.source,
          ...(item.matched_keywords ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortMode === "importance") {
        const diff = (b.importance_score ?? 0) - (a.importance_score ?? 0);
        if (diff !== 0) return diff;
      } else if (sortMode === "reliability") {
        const diff =
          (GRADE_RANK[b.reliability_grade ?? "U"] ?? 0) -
          (GRADE_RANK[a.reliability_grade ?? "U"] ?? 0);
        if (diff !== 0) return diff;
      }
      const ta = a.published_at ? Date.parse(a.published_at) : 0;
      const tb = b.published_at ? Date.parse(b.published_at) : 0;
      return tb - ta;
    });
  }, [
    combined,
    scope,
    sortMode,
    region,
    sourceTypeFilter,
    gradeFilter,
    eventFilter,
    productFilter,
    unreadOnly,
    query,
    readSet,
    bookmarkSet,
  ]);

  const handleSaveClip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipUrl.trim() || !clipTitle.trim()) return;
    onAddManualClip({
      url: clipUrl.trim(),
      title: clipTitle.trim(),
      note: clipNote.trim(),
      source_name: clipSource.trim() || "수동 클리핑",
      product_ids: clipProduct ? [clipProduct] : [],
      event_type: clipEvent,
      bookmarked: true,
    });
    setClipUrl("");
    setClipTitle("");
    setClipNote("");
    setShowClipModal(false);
    setScope("manual");
  };

  return (
    <section className="space-y-3.5">
      {/* Search + Lang + Filter Toggle + Manual Clipping */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="뉴스·보안·루머 검색..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={onToggleGlobalLang}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
        >
          <Languages className="h-4 w-4 text-sky-500" />
          {globalLang === "ko" ? "한" : "원문"}
        </button>
        <button
          type="button"
          onClick={() => setShowAdvancedFilters((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2.5 text-xs font-semibold ${
            showAdvancedFilters
              ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          }`}
        >
          <Filter className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowClipModal(true)}
          title="수동 클리핑 URL 등록"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-sky-500"
        >
          <Plus className="h-4 w-4" />
          클립
        </button>
      </div>

      {/* Scope Pills */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {(
          [
            {
              id: "personalized",
              label: `개인화 (${combined.filter((i) => i.is_personalized).length})`,
            },
            { id: "all", label: `전체 (${combined.length})` },
            {
              id: "general",
              label: `일반 IT (${combined.filter((i) => !i.is_personalized).length})`,
            },
            { id: "bookmarked", label: `북마크 (${bookmarkedIds.length})` },
            { id: "manual", label: `수동 클리핑 (${manualClips.length})` },
          ] as const
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              scope === s.id
                ? "bg-sky-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Sort & Region Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {REGION_FILTERS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRegion(r.id)}
              className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium ${
                region === r.id
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="정렬 기준"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-slate-800 dark:bg-slate-900"
          >
            <option value="importance">중요도순</option>
            <option value="latest">최신순</option>
            <option value="reliability">신뢰도순</option>
          </select>
        </div>
      </div>

      {/* Collapsible Advanced Filters */}
      {showAdvancedFilters && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-4">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">모든 제품</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={sourceTypeFilter}
            onChange={(e) => setSourceTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">모든 출처 유형</option>
            {Object.entries(SOURCE_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">모든 신뢰도 등급</option>
            {(["S", "A", "B", "C", "D", "U"] as ReliabilityGrade[]).map((g) => (
              <option key={g} value={g}>
                {RELIABILITY_META[g].label}
              </option>
            ))}
          </select>

          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">모든 정보 유형</option>
            {Object.entries(EVENT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <label className="col-span-2 flex items-center gap-2 pt-1 sm:col-span-4">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded"
            />
            <span>안 읽은 기사만 보기</span>
          </label>
        </div>
      )}

      {/* Article List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
          선택한 필터 조건에 해당하는 기사가 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <ArticleCard
              key={item.id}
              item={item}
              isRead={readSet.has(item.id)}
              isBookmarked={bookmarkSet.has(item.id)}
              effectiveLang={cardLangOverrides[item.id] ?? globalLang}
              onToggleLang={() =>
                setCardLangOverrides((prev) => ({
                  ...prev,
                  [item.id]:
                    (prev[item.id] ?? globalLang) === "ko" ? "original" : "ko",
                }))
              }
              onOpenLink={() => onOpenArticle(item)}
              onToggleRead={() => onToggleRead(item.id)}
              onToggleBookmark={() => onToggleBookmark(item.id)}
              onRemoveManual={
                item.is_manual ? () => onRemoveManualClip(item.id) : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Manual Clipping Modal (Spec Section 6.7) */}
      {showClipModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                수동 클리핑 등록 (Manual Clipping)
              </h3>
              <button
                type="button"
                onClick={() => setShowClipModal(false)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              자동 수집이 제한된 네이버 카페 글이나 SNS 링크를 직접 기록해 관리합니다.
            </p>
            <form onSubmit={handleSaveClip} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">원문 URL *</label>
                <input
                  required
                  type="url"
                  value={clipUrl}
                  onChange={(e) => setClipUrl(e.target.value)}
                  placeholder="https://cafe.naver.com/..."
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">제목 *</label>
                <input
                  required
                  value={clipTitle}
                  onChange={(e) => setClipTitle(e.target.value)}
                  placeholder="예: 아사모 S26 울트라 업데이트 후기"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">출처명</label>
                  <input
                    value={clipSource}
                    onChange={(e) => setClipSource(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">관련 제품</label>
                  <select
                    value={clipProduct}
                    onChange={(e) => setClipProduct(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">선택 안 함</option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">정보 유형</label>
                <select
                  value={clipEvent}
                  onChange={(e) => setClipEvent(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  {Object.entries(EVENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">메모 (요약)</label>
                <textarea
                  rows={3}
                  value={clipNote}
                  onChange={(e) => setClipNote(e.target.value)}
                  placeholder="핵심 내용 메모..."
                  className="w-full rounded-xl border border-slate-300 bg-transparent p-2.5 dark:border-slate-700"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowClipModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500"
                >
                  클리핑 저장
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function ArticleCard({
  item,
  isRead,
  isBookmarked,
  effectiveLang,
  onToggleLang,
  onOpenLink,
  onToggleRead,
  onToggleBookmark,
  onRemoveManual,
}: {
  item: NewsItem;
  isRead: boolean;
  isBookmarked: boolean;
  effectiveLang: LangMode;
  onToggleLang: () => void;
  onOpenLink: () => void;
  onToggleRead: () => void;
  onToggleBookmark: () => void;
  onRemoveManual?: () => void;
}) {
  const [showExplain, setShowExplain] = useState(false);
  const country = getCountryMeta(item.country);
  const grade = item.reliability_grade ?? "U";
  const relMeta = RELIABILITY_META[grade];
  const confLabel = CONFIDENCE_LABELS[item.confidence_status ?? "unknown"];

  const canToggle =
    hasDistinctKoreanTranslation(item.title, item.title_ko) ||
    hasDistinctKoreanTranslation(item.summary, item.summary_ko);

  const displayTitle =
    effectiveLang === "ko" && item.title_ko ? item.title_ko : item.title;
  const displaySummary =
    effectiveLang === "ko" && item.summary_ko ? item.summary_ko : item.summary;

  return (
    <article
      className={`rounded-2xl border p-4 transition ${
        isRead
          ? "border-slate-200/70 bg-white/70 opacity-75 dark:border-slate-800/70 dark:bg-slate-900/40"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/75"
      }`}
    >
      {/* Top Row: Reliability + Importance + Source */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {typeof item.importance_score === "number" && (
            <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300">
              중요도 {item.importance_score}
            </span>
          )}
          <span
            className={`rounded-md border px-2 py-0.5 font-semibold ${relMeta.className}`}
          >
            {relMeta.label}
          </span>
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {confLabel}
          </span>
          {item.is_manual && (
            <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
              Manual
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {canToggle && (
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Languages className="h-3 w-3 text-sky-500" />
              {effectiveLang === "ko" ? "원문" : "한"}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label="북마크"
            className={`rounded-lg p-1.5 ${
              isBookmarked
                ? "text-amber-500"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={onToggleRead}
            aria-label="읽음 토글"
            className={`rounded-lg p-1.5 ${
              isRead ? "text-emerald-500" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          {onRemoveManual && (
            <button
              type="button"
              onClick={onRemoveManual}
              aria-label="클리핑 삭제"
              className="rounded-lg p-1.5 text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Meta Line */}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span>{country.flag}</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          {item.source_name || item.source}
        </span>
        <span>
          ({SOURCE_TYPE_LABELS[item.source_type ?? "professional_media"]})
        </span>
        <span>·</span>
        <span>{formatRelativeTime(item.published_at)}</span>
      </div>

      {/* Title & Summary (Opens Korean Translation Broker Page First) */}
      <button
        type="button"
        onClick={onOpenLink}
        className="group mt-2 block w-full text-left"
      >
        <h3 className="text-[15px] font-bold leading-snug text-slate-900 group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
          {displayTitle}
          <ExternalLink className="ml-1 inline h-3.5 w-3.5 opacity-45" />
        </h3>
        {displaySummary && (
          <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {displaySummary}
          </p>
        )}
      </button>

      {/* Tags & Explain Toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(item.event_types ?? []).slice(0, 3).map((ev) => (
            <span
              key={ev}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              {EVENT_LABELS[ev] || ev}
            </span>
          ))}
          {(item.matched_keywords ?? []).slice(0, 3).map((kw) => (
            <span
              key={kw}
              className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300"
            >
              #{kw}
            </span>
          ))}
        </div>

        {(item.reliability_reason || item.score_breakdown) && (
          <button
            type="button"
            onClick={() => setShowExplain((v) => !v)}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            산정 근거
            {showExplain ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        )}
      </div>

      {showExplain && (
        <div className="mt-2.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-950/60 dark:text-slate-400 space-y-1">
          {item.reliability_reason && (
            <div>
              <strong>신뢰도 근거:</strong> {item.reliability_reason}
            </div>
          )}
          {item.score_breakdown && (
            <div>
              <strong>중요도 세부:</strong> 관련성 {item.score_breakdown.relevance} ·
              영향도 {item.score_breakdown.impact} · 최신성{" "}
              {item.score_breakdown.freshness} · 교차확인{" "}
              {item.score_breakdown.corroboration}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
