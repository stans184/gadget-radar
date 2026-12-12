import { useMemo, useState } from "react";
import { ExternalLink, Languages, Search } from "lucide-react";
import type { LangMode, NewsItem, NewsPayload } from "../types";
import {
  formatRelativeTime,
  getCountryMeta,
  hasDistinctKoreanTranslation,
} from "../utils/format";

interface NewsTabProps {
  news: NewsPayload | null;
  globalLang: LangMode;
  onToggleGlobalLang: () => void;
}

const REGION_FILTERS = [
  { id: "ALL", label: "전체 국가" },
  { id: "Global", label: "🇺🇸 글로벌/영미" },
  { id: "KR", label: "🇰🇷 한국" },
  { id: "JP", label: "🇯🇵 일본" },
  { id: "EU", label: "🇩🇪 유럽" },
  { id: "CN", label: "🇨🇳 중국" },
];

export function NewsTab({ news, globalLang, onToggleGlobalLang }: NewsTabProps) {
  const [selectedRegion, setSelectedRegion] = useState("ALL");
  const [selectedKeyword, setSelectedKeyword] = useState("ALL");
  const [query, setQuery] = useState("");
  const [cardLangOverrides, setCardLangOverrides] = useState<
    Record<string, LangMode>
  >({});

  const items = news?.items ?? [];
  const keywords = news?.keywords ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedRegion !== "ALL") {
        const region = getCountryMeta(item.country).region;
        if (region !== selectedRegion) return false;
      }
      if (
        selectedKeyword !== "ALL" &&
        !item.matched_keywords.includes(selectedKeyword)
      ) {
        return false;
      }
      if (q) {
        const hay = [
          item.title,
          item.title_ko,
          item.summary,
          item.summary_ko,
          item.source,
          ...item.matched_keywords,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedRegion, selectedKeyword, query]);

  const toggleCardLang = (id: string, current: LangMode) => {
    setCardLangOverrides((prev) => ({
      ...prev,
      [id]: current === "ko" ? "original" : "ko",
    }));
  };

  return (
    <section className="space-y-3.5">
      {/* Search & Global Original/Korean Switch */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="글로벌 뉴스·루머 검색..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={onToggleGlobalLang}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <Languages className="h-4 w-4 text-sky-500" />
          {globalLang === "ko" ? "번역" : "원문"}
        </button>
      </div>

      {/* Country / Region Chips */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {REGION_FILTERS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedRegion(r.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              selectedRegion === r.id
                ? "bg-sky-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Keyword Chips */}
      {keywords.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          <button
            type="button"
            onClick={() => setSelectedKeyword("ALL")}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              selectedKeyword === "ALL"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
            }`}
          >
            전체 키워드 ({items.length})
          </button>
          {keywords.map((kw) => (
            <button
              key={kw}
              type="button"
              onClick={() => setSelectedKeyword(kw)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                selectedKeyword === kw
                  ? "bg-violet-600 text-white"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
              }`}
            >
              #{kw}
            </button>
          ))}
        </div>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          조건에 맞는 글로벌 뉴스·루머가 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <NewsCard
              key={item.id}
              item={item}
              effectiveLang={cardLangOverrides[item.id] ?? globalLang}
              onToggleLang={() =>
                toggleCardLang(item.id, cardLangOverrides[item.id] ?? globalLang)
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function NewsCard({
  item,
  effectiveLang,
  onToggleLang,
}: {
  item: NewsItem;
  effectiveLang: LangMode;
  onToggleLang: () => void;
}) {
  const country = getCountryMeta(item.country);
  const canToggle =
    hasDistinctKoreanTranslation(item.title, item.title_ko) ||
    hasDistinctKoreanTranslation(item.summary, item.summary_ko);

  const displayTitle =
    effectiveLang === "ko" && item.title_ko ? item.title_ko : item.title;
  const displaySummary =
    effectiveLang === "ko" && item.summary_ko ? item.summary_ko : item.summary;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700">
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1.5 truncate">
          <span>{country.flag}</span>
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {item.source}
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 uppercase text-[10px] dark:bg-slate-800">
            {item.lang}
          </span>
          <span>·</span>
          <span>{formatRelativeTime(item.published_at)}</span>
        </div>

        {canToggle && (
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 transition active:scale-95 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Languages className="h-3 w-3 text-sky-500" />
            {effectiveLang === "ko" ? "원문" : "한국어"}
          </button>
        )}
      </div>

      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        className="group mt-2 block"
      >
        <h3 className="text-[15px] font-bold leading-snug text-slate-900 group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
          {displayTitle}
          <ExternalLink className="ml-1 inline h-3.5 w-3.5 opacity-50" />
        </h3>
      </a>

      {displaySummary && (
        <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {displaySummary}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {item.matched_keywords.map((kw) => (
          <span
            key={kw}
            className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300"
          >
            #{kw}
          </span>
        ))}
      </div>
    </article>
  );
}
