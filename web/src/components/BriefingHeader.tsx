import { AlertTriangle, BellDot, Clock, Globe2, Sparkles } from "lucide-react";
import { formatKstDateTime, formatRelativeTime } from "../utils/format";

interface BriefingHeaderProps {
  pendingCount: number;
  recent7dCount: number;
  newsCount: number;
  errorCount: number;
  updatedAt: string | null;
  onClickPending: () => void;
  onClickNews: () => void;
  onClickHealth: () => void;
}

export function BriefingHeader({
  pendingCount,
  recent7dCount,
  newsCount,
  errorCount,
  updatedAt,
  onClickPending,
  onClickNews,
  onClickHealth,
}: BriefingHeaderProps) {
  return (
    <section aria-label="아침 30초 브리핑" className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          아침 30초 브리핑
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {updatedAt
            ? `${formatKstDateTime(updatedAt)} (${formatRelativeTime(updatedAt)})`
            : "수집 대기"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={onClickPending}
          className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            pendingCount > 0
              ? "border-amber-500/40 bg-amber-500/10 dark:bg-amber-500/15"
              : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              업데이트 대기
            </span>
            <BellDot
              className={`h-4 w-4 ${
                pendingCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-400"
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              className={`text-2xl font-bold tracking-tight ${
                pendingCount > 0
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {pendingCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">건</span>
          </div>
        </button>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              최근 7일 릴리즈
            </span>
            <Sparkles className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {recent7dCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">건</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClickNews}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/70"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              관심 뉴스·루머
            </span>
            <Globe2 className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {newsCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">건</span>
          </div>
        </button>

        <button
          type="button"
          onClick={onClickHealth}
          className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
            errorCount > 0
              ? "border-rose-500/40 bg-rose-500/10 dark:bg-rose-500/15"
              : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              수집기 헬스
            </span>
            <AlertTriangle
              className={`h-4 w-4 ${
                errorCount > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-500"
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            {errorCount > 0 ? (
              <>
                <span className="text-2xl font-bold tracking-tight text-rose-700 dark:text-rose-300">
                  {errorCount}
                </span>
                <span className="text-xs text-rose-600 dark:text-rose-400">
                  점검 필요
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
  );
}
