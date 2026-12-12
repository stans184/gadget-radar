import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FlaskConical,
  Languages,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  Trash2,
} from "lucide-react";
import type { LangMode, NewsPayload, StatePayload, ThemeMode } from "../types";
import { formatKstDateTime, getCountryMeta } from "../utils/format";

interface SettingsTabProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  globalLang: LangMode;
  onChangeGlobalLang: (mode: LangMode) => void;
  showBeta: boolean;
  onToggleShowBeta: () => void;
  state: StatePayload | null;
  news: NewsPayload | null;
  exportJson: () => string;
  importJson: (raw: string) => { ok: boolean; error?: string };
  clearAll: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsTab({
  theme,
  onChangeTheme,
  globalLang,
  onChangeGlobalLang,
  showBeta,
  onToggleShowBeta,
  state,
  news,
  exportJson,
  importJson,
  clearAll,
  onNotify,
}: SettingsTabProps) {
  const [importText, setImportText] = useState("");
  const [showImportBox, setShowImportBox] = useState(false);

  const handleCopyBackup = async () => {
    try {
      await navigator.clipboard.writeText(exportJson());
      onNotify("내 기기 버전 백업 JSON이 클립보드에 복사되었습니다.");
    } catch {
      setImportText(exportJson());
      setShowImportBox(true);
      onNotify("클립보드 권한이 없어 아래 입력창에 백업 JSON을 표시했습니다.");
    }
  };

  const handleRestore = () => {
    const res = importJson(importText);
    if (res.ok) {
      setShowImportBox(false);
      setImportText("");
      onNotify("내 기기 설치 버전 기록이 복원되었습니다.");
    } else {
      onNotify(res.error || "복원에 실패했습니다.");
    }
  };

  return (
    <section className="space-y-4">
      {/* Appearance: 3-Way Theme Toggle */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          화면 테마
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          시스템 설정에 맞추거나 라이트/다크 모드를 직접 고정할 수 있습니다.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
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
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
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

      {/* Translation & Beta Display Preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 space-y-4">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
            <Languages className="h-4 w-4 text-sky-500" />
            릴리즈 노트·뉴스 기본 표시 언어
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeGlobalLang("ko")}
              className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                globalLang === "ko"
                  ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
              }`}
            >
              한국어 번역 우선
            </button>
            <button
              type="button"
              onClick={() => onChangeGlobalLang("original")}
              className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                globalLang === "original"
                  ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
              }`}
            >
              해외 원문 우선
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3.5 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
              <FlaskConical className="h-4 w-4 text-violet-500" />
              베타(Beta/RC) 펌웨어 함께 표시
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              iOS/macOS Beta, One UI Beta 및 오픈소스 프리릴리즈 노출
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showBeta}
            onClick={onToggleShowBeta}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition ${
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

      {/* LocalStorage Backup & Restore */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          내 설치 버전 백업 / 복원 (LocalStorage)
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          홈 화면 웹 앱과 일반 브라우저는 저장소가 분리됩니다. 기기를 바꾸거나
          캐시를 정리하기 전 백업해두세요.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyBackup}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5" />
            백업 복사
          </button>
          <button
            type="button"
            onClick={() => setShowImportBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            JSON 복원
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("저장된 내 설치 버전 기록을 모두 초기화할까요?")) {
                clearAll();
                onNotify("설치 버전 기록이 초기화되었습니다.");
              }
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            초기화
          </button>
        </div>

        {showImportBox && (
          <div className="mt-3 space-y-2">
            <textarea
              rows={4}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"iphone-16-pro": {"version": "27.2.1"}}'
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            />
            <button
              type="button"
              onClick={handleRestore}
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              복원 적용
            </button>
          </div>
        )}
      </div>

      {/* PWA Install Tip */}
      <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4 text-xs text-sky-900 dark:text-sky-200">
        <div className="flex items-center gap-1.5 font-bold">
          <Smartphone className="h-4 w-4" />
          홈 화면에 추가해서 앱처럼 사용하기
        </div>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 opacity-90">
          <li>
            <strong>iPhone (Safari):</strong> 하단 공유 버튼(↑) →{" "}
            <em>홈 화면에 추가</em>
          </li>
          <li>
            <strong>Galaxy (Chrome / 삼성 인터넷):</strong> 우측 메뉴(⋮) →{" "}
            <em>홈 화면에 추가 / 앱 설치</em>
          </li>
        </ul>
      </div>

      {/* Source Health Dashboard */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            수집기 헬스 체크 (Source Health)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            마지막 수집: {formatKstDateTime(state?.updated_at)}
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            펌웨어 소스 ({state?.devices.length ?? 0})
          </div>
          {(state?.devices ?? []).map((dev) => {
            const ok = dev.health?.status === "ok";
            return (
              <div
                key={dev.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-950/60"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {dev.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {dev.adapter} · {dev.latest_version ?? "미수집"}
                  </div>
                  {!ok && dev.health?.error && (
                    <div className="mt-1 break-all text-[11px] text-rose-600 dark:text-rose-400">
                      {dev.health.error}
                    </div>
                  )}
                </div>
                {ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                )}
              </div>
            );
          })}
        </div>

        {news?.feeds_health && news.feeds_health.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              글로벌 뉴스 RSS ({news.feeds_health.length})
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {news.feeds_health.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {getCountryMeta(f.country).flag} {f.name}
                    <span className="ml-1 text-[11px] text-slate-400">
                      ({f.matched_count}건)
                    </span>
                  </span>
                  {f.status === "ok" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
