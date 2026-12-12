import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Languages,
  Layers,
  ShieldAlert,
} from "lucide-react";
import type { IssueRecord, LangMode, NewsItem } from "../types";
import {
  buildGoogleTranslatePageUrl,
  CONFIDENCE_LABELS,
  EVENT_LABELS,
  formatKstDateTime,
  formatRelativeTime,
  getCountryMeta,
  hasDistinctKoreanTranslation,
  RELIABILITY_META,
  SOURCE_TYPE_LABELS,
} from "../utils/format";

interface ArticleBrokerModalProps {
  article: NewsItem | null;
  relatedIssue: IssueRecord | null;
  globalLang: LangMode;
  isBookmarked: boolean;
  onClose: () => void;
  onToggleBookmark: (id: string) => void;
  onNotify: (msg: string) => void;
}

type ViewMode = "ko" | "both" | "original";

export function ArticleBrokerModal({
  article,
  relatedIssue,
  globalLang,
  isBookmarked,
  onClose,
  onToggleBookmark,
  onNotify,
}: ArticleBrokerModalProps) {
  const [viewMode, setViewMode] = useState<ViewMode>(
    globalLang === "original" ? "original" : "ko"
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setViewMode(globalLang === "original" ? "original" : "ko");
    setCopied(false);
  }, [article?.id, globalLang]);

  useEffect(() => {
    if (!article) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [article, onClose]);

  if (!article) return null;

  const country = getCountryMeta(article.country);
  const grade = article.reliability_grade ?? "U";
  const relMeta = RELIABILITY_META[grade];
  const confLabel = CONFIDENCE_LABELS[article.confidence_status ?? "unknown"];
  const isKoreanSource = article.lang === "ko" || article.language === "ko";

  const hasKoTitle = hasDistinctKoreanTranslation(article.title, article.title_ko);
  const hasKoSummary = hasDistinctKoreanTranslation(
    article.summary,
    article.summary_ko
  );
  const canCompare = hasKoTitle || hasKoSummary;

  const fullTranslateUrl = buildGoogleTranslatePageUrl(article.url);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(article.url);
      setCopied(true);
      onNotify("원문 링크가 복사되었습니다.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("링크 복사에 실패했습니다.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="기사 한글 번역 브로커 페이지"
      className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-slate-950 sm:items-center sm:justify-center sm:bg-black/60 sm:p-4 sm:backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-2xl sm:dark:border-slate-800">
        {/* Sticky Broker Top Bar */}
        <header className="pt-safe flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            목록으로
          </button>

          <div className="flex items-center gap-1.5">
            {canCompare && (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
                {(
                  [
                    { id: "ko", label: "한글" },
                    { id: "both", label: "함께" },
                    { id: "original", label: "원문" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      viewMode === m.id
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onToggleBookmark(article.id)}
              aria-label="북마크"
              className={`rounded-xl border border-slate-200 p-2 dark:border-slate-800 ${
                isBookmarked ? "text-amber-500" : "text-slate-500"
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${isBookmarked ? "fill-current" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="링크 복사"
              className="rounded-xl border border-slate-200 p-2 text-slate-500 dark:border-slate-800"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Source & Trust Badges */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {typeof article.importance_score === "number" && (
                <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                  중요도 {article.importance_score}
                </span>
              )}
              <span
                className={`rounded-md border px-2 py-0.5 font-semibold ${relMeta.className}`}
              >
                {relMeta.label}
              </span>
              <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {confLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{country.flag}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {article.source_name || article.source}
              </span>
              <span>
                ({SOURCE_TYPE_LABELS[article.source_type ?? "professional_media"]})
              </span>
              <span>·</span>
              <span>
                {article.published_at
                  ? `${formatKstDateTime(article.published_at)} (${formatRelativeTime(article.published_at)})`
                  : "게시 시각 미확인"}
              </span>
            </div>
          </div>

          {/* Unconfirmed Warning if applicable */}
          {article.confidence_status === "unconfirmed" &&
            (article.reliability_grade === "C" ||
              article.reliability_grade === "D") && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  비공식 조기 신호 출처의 미확인 정보입니다. 제조사 공식 발표와
                  구분해서 참고하세요.
                </span>
              </div>
            )}

          {/* Translated / Original Headline & Briefing Body */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            {(viewMode === "ko" || viewMode === "both") && (
              <div className="space-y-2.5">
                {!isKoreanSource && (
                  <div className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    <Languages className="h-3 w-3" />
                    한국어 번역 요약
                  </div>
                )}
                <h2 className="text-lg font-extrabold leading-snug text-slate-900 dark:text-white">
                  {article.title_ko || article.title}
                </h2>
                {(article.summary_ko || article.summary) && (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {article.summary_ko || article.summary}
                  </p>
                )}
              </div>
            )}

            {viewMode === "both" && canCompare && (
              <hr className="border-slate-200 dark:border-slate-800" />
            )}

            {(viewMode === "original" || (viewMode === "both" && canCompare)) && (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Original ({article.lang || article.language || "en"})
                </div>
                <h3 className="text-base font-bold leading-snug text-slate-800 dark:text-slate-100">
                  {article.title}
                </h3>
                {article.summary && (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {article.summary}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Primary Action CTAs: Full-Page Korean Translation + Direct Original Link */}
          <div className="space-y-2">
            {!isKoreanSource && (
              <a
                href={fullTranslateUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] hover:bg-sky-500"
              >
                <Globe2 className="h-4 w-4" />
                원문 페이지 전체를 한국어로 번역해 보기
                <ExternalLink className="h-4 w-4 opacity-80" />
              </a>
            )}

            <a
              href={article.url}
              target="_blank"
              rel="noreferrer"
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition active:scale-[0.99] ${
                isKoreanSource
                  ? "bg-sky-600 text-white shadow-sm hover:bg-sky-500"
                  : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              원문 링크로 바로 이동 ({article.source_name || article.source})
              <ExternalLink className="h-4 w-4 opacity-70" />
            </a>
          </div>

          {/* Tags & Related Issue Cluster */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap gap-1.5">
              {(article.event_types ?? []).map((ev) => (
                <span
                  key={ev}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {EVENT_LABELS[ev] || ev}
                </span>
              ))}
              {(article.matched_keywords ?? []).map((kw) => (
                <span
                  key={kw}
                  className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300"
                >
                  #{kw}
                </span>
              ))}
            </div>

            {article.reliability_reason && (
              <div className="text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">
                  신뢰도 산정 근거:
                </strong>{" "}
                {article.reliability_reason}
              </div>
            )}

            {article.score_breakdown && (
              <div className="text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">
                  중요도 세부 점수:
                </strong>{" "}
                관련성 {article.score_breakdown.relevance} · 영향도{" "}
                {article.score_breakdown.impact} · 최신성{" "}
                {article.score_breakdown.freshness} · 교차확인{" "}
                {article.score_breakdown.corroboration}
              </div>
            )}

            {relatedIssue && (
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
                <Layers className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                <span>
                  연결된 이슈: 관련 기사{" "}
                  <strong>{relatedIssue.article_count}건</strong> · 매체{" "}
                  <strong>{relatedIssue.unique_publisher_count}곳</strong> ·
                  독립 출처{" "}
                  <strong>{relatedIssue.independent_source_count}곳</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
