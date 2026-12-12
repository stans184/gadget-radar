import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FlaskConical,
  History,
  Languages,
  Pencil,
  Star,
  X,
} from "lucide-react";
import type { DeviceRecord, InstalledVersionsMap, LangMode } from "../types";
import {
  formatRelativeTime,
  formatShortDate,
  getDeviceStatus,
  hasDistinctKoreanTranslation,
  normalizeVersion,
  TAG_META,
} from "../utils/format";

interface DeviceCardProps {
  device: DeviceRecord;
  installedMap: InstalledVersionsMap;
  globalLang: LangMode;
  showBeta: boolean;
  onUpdateInstalled: (deviceId: string, version: string) => void;
}

export function DeviceCard({
  device,
  installedMap,
  globalLang,
  showBeta,
  onUpdateInstalled,
}: DeviceCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftVersion, setDraftVersion] = useState(
    installedMap[device.id]?.version ?? ""
  );
  const [localLang, setLocalLang] = useState<LangMode | null>(null);

  const effectiveLang = localLang ?? globalLang;
  const installedVersion = installedMap[device.id]?.version ?? "";
  const status = getDeviceStatus(device, installedMap, showBeta);

  const hasKoChangelog = hasDistinctKoreanTranslation(
    device.changelog,
    device.changelog_ko
  );
  const displayedChangelog =
    effectiveLang === "ko" && device.changelog_ko
      ? device.changelog_ko
      : device.changelog;

  const hasBetaKo = hasDistinctKoreanTranslation(
    device.beta?.changelog,
    device.beta?.changelog_ko
  );
  const displayedBetaChangelog =
    effectiveLang === "ko" && device.beta?.changelog_ko
      ? device.beta.changelog_ko
      : device.beta?.changelog;

  const isSyncedToLatest =
    Boolean(installedVersion) &&
    Boolean(device.latest_version) &&
    normalizeVersion(installedVersion) === normalizeVersion(device.latest_version);

  const isSyncedToBeta =
    Boolean(installedVersion) &&
    Boolean(device.beta?.version) &&
    normalizeVersion(installedVersion) === normalizeVersion(device.beta?.version);

  const statusBadge = {
    needs_update: {
      text: "업데이트 필요",
      cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
    },
    error: {
      text: "파싱 점검 필요",
      cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35",
    },
    recent: {
      text: "최근 릴리즈",
      cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
    },
    up_to_date: {
      text: "최신 유지 중",
      cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
    },
    unset: {
      text: "버전 미입력",
      cls: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
    },
  }[status];

  const handleSaveDraft = () => {
    onUpdateInstalled(device.id, draftVersion);
    setEditing(false);
  };

  return (
    <article
      className={`overflow-hidden rounded-2xl border transition ${
        status === "needs_update"
          ? "border-amber-500/45 bg-white shadow-sm shadow-amber-500/5 dark:bg-slate-900/90"
          : status === "error"
            ? "border-rose-500/40 bg-white dark:bg-slate-900/80"
            : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70"
      }`}
    >
      <div className="p-4">
        {/* Top Row: Badges */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}
            >
              {statusBadge.text}
            </span>
            {device.owned && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                <Star className="h-3 w-3 fill-current" />내 기기
              </span>
            )}
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {device.category}
            </span>
          </div>

          {device.release_url && (
            <a
              href={device.release_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400"
            >
              공식 링크
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Device Title */}
        <div className="mt-2.5">
          <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            {device.name}
          </h3>
          {device.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {device.subtitle}
            </p>
          )}
        </div>

        {/* Version Comparison Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              최신 버전
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 break-all">
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {device.latest_version ?? "수집 실패"}
              </span>
              {device.is_prerelease && (
                <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                  Beta
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {device.published_at
                ? `${formatShortDate(device.published_at)} · ${formatRelativeTime(device.published_at)}`
                : device.build
                  ? `빌드 ${device.build}`
                  : "배포일 미기재"}
            </div>
          </div>

          <div className="border-l border-slate-200 pl-2.5 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>내 설치 버전</span>
              {!editing && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftVersion(installedVersion);
                    setEditing(true);
                  }}
                  className="inline-flex items-center gap-0.5 text-sky-600 hover:underline dark:text-sky-400"
                >
                  <Pencil className="h-3 w-3" />
                  수정
                </button>
              )}
            </div>
            <div className="mt-0.5 break-all font-mono text-sm font-semibold text-slate-800 dark:text-slate-200">
              {installedVersion || (
                <span className="font-sans text-xs font-normal text-slate-400">
                  미입력
                </span>
              )}
            </div>
            {installedMap[device.id]?.updatedAt && (
              <div className="mt-0.5 text-[11px] text-slate-400">
                기록 {formatRelativeTime(installedMap[device.id].updatedAt)}
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Beta Track Banner */}
        {showBeta && device.beta && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-xs">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-200">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  베타 채널: <span className="font-mono">{device.beta.version}</span>
                </span>
              </div>
              {device.beta.published_at && (
                <div className="mt-0.5 text-[11px] text-violet-700/80 dark:text-violet-300/80">
                  {formatShortDate(device.beta.published_at)} (
                  {formatRelativeTime(device.beta.published_at)})
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!isSyncedToBeta && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInstalled(device.id, device.beta!.version)
                  }
                  className="rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition active:scale-95 hover:bg-violet-500"
                >
                  베타 설치됨
                </button>
              )}
              {device.beta.url && (
                <a
                  href={device.beta.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="베타 상세 링크"
                  className="rounded-lg p-1.5 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Inline Version Editor */}
        {editing && (
          <div className="mt-2.5 space-y-2 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={draftVersion}
                onChange={(e) => setDraftVersion(e.target.value)}
                placeholder="예: 27.2.1 또는 빌드번호"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveDraft();
                  if (e.key === "Escape") setEditing(false);
                }}
              />
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Check className="h-3.5 w-3.5" />
                저장
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                aria-label="닫기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {(device.latest_version || device.history.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">빠른 선택:</span>
                {device.latest_version && (
                  <button
                    type="button"
                    onClick={() => setDraftVersion(device.latest_version!)}
                    className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                  >
                    {device.latest_version}
                  </button>
                )}
                {device.history.slice(0, 2).map((h) => (
                  <button
                    key={h.version}
                    type="button"
                    onClick={() => setDraftVersion(h.version)}
                    className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                  >
                    {h.version}
                  </button>
                ))}
                {installedVersion && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateInstalled(device.id, "");
                      setEditing(false);
                    }}
                    className="ml-auto text-rose-600 hover:underline dark:text-rose-400"
                  >
                    기록 삭제
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Health Error Warning */}
        {device.health?.status === "error" && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold">
                파싱 점검 필요 (연속 {device.health.consecutive_failures}회 실패)
              </div>
              <div className="mt-0.5 break-all text-[11px] opacity-85">
                {device.health.error || "소스 응답을 파싱하지 못했습니다."}
              </div>
            </div>
          </div>
        )}

        {/* Tags + Primary Actions */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {device.tags.map((tag) => {
              const meta = TAG_META[tag] || {
                label: tag,
                className:
                  "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
              };
              return (
                <span
                  key={tag}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.className}`}
                >
                  {meta.label}
                </span>
              );
            })}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {device.latest_version && !isSyncedToLatest && (
              <button
                type="button"
                onClick={() =>
                  onUpdateInstalled(device.id, device.latest_version!)
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition active:scale-95 hover:bg-sky-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                업데이트 완료
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              상세
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Accordion: Changelog + Beta Notes + Previous Version History */}
      {expanded && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/40 space-y-4">
          {/* Changelog Header + Per-card Language Toggle */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                릴리즈 노트
              </span>
              {(hasKoChangelog || hasBetaKo) && (
                <button
                  type="button"
                  onClick={() =>
                    setLocalLang(effectiveLang === "ko" ? "original" : "ko")
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Languages className="h-3.5 w-3.5 text-sky-500" />
                  {effectiveLang === "ko" ? "원문 보기" : "한국어 번역 보기"}
                </button>
              )}
            </div>

            {displayedChangelog ? (
              <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                {displayedChangelog}
              </div>
            ) : (
              <p className="text-slate-500">제공된 릴리즈 노트가 없습니다.</p>
            )}
          </div>

          {/* Beta Changelog if present */}
          {showBeta && device.beta && displayedBetaChangelog && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-300">
                <FlaskConical className="h-3.5 w-3.5" />
                베타 릴리즈 메모 ({device.beta.version})
              </div>
              <div className="whitespace-pre-wrap break-words rounded-xl border border-violet-500/20 bg-violet-500/5 p-3 leading-relaxed text-slate-700 dark:text-slate-300">
                {displayedBetaChangelog}
              </div>
            </div>
          )}

          {/* Previous Versions History */}
          {device.history.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <History className="h-3.5 w-3.5" />
                이전 버전 히스토리 ({device.history.length})
              </div>
              <div className="space-y-2">
                {device.history.map((item) => {
                  const text =
                    effectiveLang === "ko" && item.changelog_ko
                      ? item.changelog_ko
                      : item.changelog;
                  return (
                    <div
                      key={`${item.version}-${item.build ?? ""}`}
                      className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {item.version}
                          {item.is_prerelease && (
                            <span className="ml-1.5 rounded bg-violet-500/15 px-1.5 py-0.5 font-sans text-[10px] text-violet-600 dark:text-violet-300">
                              Beta
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatShortDate(item.published_at)}
                        </span>
                      </div>
                      {text && (
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] text-slate-600 dark:text-slate-400">
                          {text}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
