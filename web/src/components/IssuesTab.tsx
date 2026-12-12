import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  ShieldAlert,
} from "lucide-react";
import type {
  DeviceRecord,
  IssueRecord,
  LangMode,
  NewsItem,
  PreferencesConfig,
} from "../types";
import {
  CONFIDENCE_LABELS,
  EVENT_LABELS,
  formatRelativeTime,
  RELIABILITY_META,
} from "../utils/format";

interface IssuesTabProps {
  issues: IssueRecord[];
  articles: NewsItem[];
  devices: DeviceRecord[];
  preferences: PreferencesConfig;
  globalLang: LangMode;
  onOpenArticle: (article: NewsItem) => void;
}

type IssueFilter = "all" | "my_products" | "security_defect" | "rumors" | "user_issues";

export function IssuesTab({
  issues,
  articles,
  devices,
  preferences,
  globalLang,
  onOpenArticle,
}: IssuesTabProps) {
  const [filter, setFilter] = useState<IssueFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const articlesById = useMemo(
    () => new Map(articles.map((a) => [a.id, a])),
    [articles]
  );
  const deviceNameById = useMemo(
    () => new Map(devices.map((d) => [d.id, d.name])),
    [devices]
  );

  const myProductSet = useMemo(
    () => new Set([...preferences.owned_devices, ...preferences.watchlist]),
    [preferences.owned_devices, preferences.watchlist]
  );

  const filtered = useMemo(() => {
    return issues.filter((iss) => {
      if (filter === "my_products") {
        return iss.product_ids.some((pid) => myProductSet.has(pid));
      }
      if (filter === "security_defect") {
        return iss.event_types.some(
          (e) =>
            e === "security_vulnerability" ||
            e === "security_patch" ||
            e === "known_defect"
        );
      }
      if (filter === "rumors") {
        return iss.event_types.some((e) => e === "rumor" || e === "leak");
      }
      if (filter === "user_issues") {
        return iss.event_types.some(
          (e) => e === "user_issue" || e === "known_defect"
        );
      }
      return true;
    });
  }, [issues, filter, myProductSet]);

  return (
    <section className="space-y-3.5">
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
          <Layers className="h-4 w-4 text-sky-500" />
          이슈 클러스터링 & 원출처 추적
        </div>
        <p className="mt-1 leading-relaxed">
          여러 매체가 같은 사건을 보도한 경우 하나로 묶고,{" "}
          <strong>전체 기사 수</strong>와{" "}
          <strong>확인된 독립 출처 수</strong>를 구분해 표시합니다. 동일 원출처(블로그/팁스터)를 여러 매체가 인용한 경우는 독립 교차확인으로 계산하지 않습니다.
        </p>
      </div>

      {/* Filter Pills */}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {(
          [
            { id: "all", label: `전체 이슈 (${issues.length})` },
            { id: "my_products", label: "내 보유·관심 제품" },
            { id: "security_defect", label: "보안·결함" },
            { id: "user_issues", label: "사용자 제보" },
            { id: "rumors", label: "루머·유출" },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              filter === f.id
                ? "bg-sky-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
          해당 조건의 이슈 클러스터가 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((iss) => {
            const relMeta = RELIABILITY_META[iss.reliability_grade] || RELIABILITY_META.U;
            const confLabel = CONFIDENCE_LABELS[iss.confidence_status] || iss.confidence_status;
            const isExpanded = expandedId === iss.id;
            const members = iss.article_ids
              .map((aid) => articlesById.get(aid))
              .filter((a): a is NewsItem => Boolean(a));
            const title =
              globalLang === "ko" && iss.title_ko ? iss.title_ko : iss.title;
            const summary =
              globalLang === "ko" && iss.summary_ko
                ? iss.summary_ko
                : iss.summary;
            const isCommunityOnly =
              iss.reliability_grade === "D" &&
              iss.confidence_status === "unconfirmed";

            return (
              <article
                key={iss.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/75"
              >
                <div className="p-4">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                      중요도 {iss.importance_score}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-semibold ${relMeta.className}`}
                    >
                      {relMeta.label}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {confLabel}
                    </span>
                    {iss.official_confirmation_url && (
                      <a
                        href={iss.official_confirmation_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        공식 확인
                      </a>
                    )}
                  </div>

                  <h3 className="mt-2 text-[15px] font-bold leading-snug text-slate-900 dark:text-white">
                    {title}
                  </h3>
                  {summary && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {summary}
                    </p>
                  )}

                  {isCommunityOnly && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-800 dark:text-orange-300">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      커뮤니티 조기 제보 단계이며 제품 전반의 결함이나 공식 확인 사실이 아닙니다.
                    </div>
                  )}

                  {/* Stats & Product Chips */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>
                        기사 <strong>{iss.article_count}</strong>건
                      </span>
                      <span>·</span>
                      <span>
                        매체 <strong>{iss.unique_publisher_count}</strong>곳
                      </span>
                      <span>·</span>
                      <span>
                        독립 출처{" "}
                        <strong>{iss.independent_source_count}</strong>곳
                      </span>
                      <span>·</span>
                      <span>최근 {formatRelativeTime(iss.last_seen_at)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : iss.id)
                      }
                      className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400"
                    >
                      관련 기사 ({members.length})
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {iss.product_ids.map((pid) => (
                      <span
                        key={pid}
                        className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300"
                      >
                        {deviceNameById.get(pid) || pid}
                      </span>
                    ))}
                    {iss.event_types.slice(0, 3).map((ev) => (
                      <span
                        key={ev}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {EVENT_LABELS[ev] || ev}
                      </span>
                    ))}
                  </div>
                </div>

                {isExpanded && members.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    {members.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onOpenArticle(m)}
                        className="flex w-full items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-left text-xs hover:border-sky-400 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {globalLang === "ko" && m.title_ko
                              ? m.title_ko
                              : m.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {m.source_name || m.source} · 등급{" "}
                            {m.reliability_grade} ·{" "}
                            {formatRelativeTime(m.published_at)}
                          </div>
                        </div>
                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
