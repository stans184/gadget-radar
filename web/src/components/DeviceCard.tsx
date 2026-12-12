import { useState } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  ExternalLink,
  FlaskConical,
  History,
  Languages,
  Newspaper,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  DeviceRecord,
  InstalledVersionsMap,
  LangMode,
  ProductLifecycle,
} from "../types";
import {
  formatRelativeTime,
  formatShortDate,
  getDeviceStatus,
  hasDistinctKoreanTranslation,
  HEALTH_STATUS_META,
  normalizeVersion,
  TAG_META,
} from "../utils/format";

interface DeviceCardProps {
  device: DeviceRecord;
  lifecycle: ProductLifecycle;
  installedMap: InstalledVersionsMap;
  globalLang: LangMode;
  showBeta: boolean;
  relatedNewsCount: number;
  relatedIssuesCount: number;
  onUpdateInstalled: (deviceId: string, version: string) => void;
  onChangeLifecycle: (deviceId: string, lifecycle: ProductLifecycle) => void;
  onOpenDetail: (device: DeviceRecord) => void;
  onDeleteCustom?: (deviceId: string) => void;
}

export function DeviceCard({
  device,
  lifecycle,
  installedMap,
  globalLang,
  showBeta,
  relatedNewsCount,
  relatedIssuesCount,
  onUpdateInstalled,
  onChangeLifecycle,
  onOpenDetail,
  onDeleteCustom,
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
  const fwSupported = device.firmware_supported !== false;

  const hasKoChangelog = hasDistinctKoreanTranslation(
    device.changelog,
    device.changelog_ko
  );
  const displayedChangelog =
    effectiveLang === "ko" && device.changelog_ko
      ? device.changelog_ko
      : device.changelog;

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
    unsupported: {
      text: "펌웨어 미지원 (뉴스 추적)",
      cls: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25",
    },
    unset: {
      text: "버전 미입력",
      cls: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
    },
  }[status];

  const betaHealthMeta = device.beta_health
    ? HEALTH_STATUS_META[device.beta_health.status]
    : null;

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
        {/* Top Badges & Lifecycle Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}
            >
              {statusBadge.text}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {device.category}
            </span>
            {device.is_custom && (
              <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                Custom
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: "owned", label: "보유", Icon: Star },
                { id: "watching", label: "관심", Icon: Eye },
                { id: "archived", label: "보관", Icon: Archive },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeLifecycle(device.id, id)}
                title={`상태를 '${label}'으로 변경`}
                className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                  lifecycle === id
                    ? id === "owned"
                      ? "bg-sky-600 text-white"
                      : id === "watching"
                        ? "bg-violet-600 text-white"
                        : "bg-slate-700 text-white"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
            {device.is_custom && onDeleteCustom && (
              <button
                type="button"
                onClick={() => onDeleteCustom(device.id)}
                title="사용자 정의 제품 삭제"
                className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Title */}
        <div className="mt-2.5 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              {device.name}
            </h3>
            {device.subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {device.subtitle}
              </p>
            )}
          </div>
          {device.release_url && fwSupported && (
            <a
              href={device.release_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-500 hover:text-sky-600 dark:text-slate-400"
            >
              공식
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Firmware Version Box (Only for Firmware-Supported Products) */}
        {fwSupported ? (
          <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                최신 정식 버전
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
        ) : (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
            미출시 또는 검증된 펌웨어 수집기가 없는 제품입니다. 뉴스·루머·이슈 키워드 모니터링이 활성화되어 있습니다.
          </div>
        )}

        {/* Independent Beta Track & Beta Health */}
        {fwSupported && showBeta && (device.beta || device.beta_health) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-xs">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-200">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  베타:{" "}
                  <span className="font-mono">
                    {device.beta?.version ?? "수집 대기"}
                  </span>
                </span>
                {betaHealthMeta && device.beta_health?.status !== "healthy" && (
                  <span className={`text-[10px] ${betaHealthMeta.className}`}>
                    ({betaHealthMeta.label})
                  </span>
                )}
              </div>
              {device.beta?.published_at && (
                <div className="mt-0.5 text-[11px] text-violet-700/80 dark:text-violet-300/80">
                  {formatShortDate(device.beta.published_at)} (
                  {formatRelativeTime(device.beta.published_at)})
                </div>
              )}
            </div>
            {device.beta && (
              <div className="flex shrink-0 items-center gap-1.5">
                {!isSyncedToBeta && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateInstalled(device.id, device.beta!.version)
                    }
                    className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                  >
                    베타 설치됨
                  </button>
                )}
                {device.beta.url && (
                  <a
                    href={device.beta.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg p-1 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}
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
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white"
              >
                <Check className="h-3.5 w-3.5" />
                저장
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {(device.latest_version || device.history.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500">빠른 선택:</span>
                {device.latest_version && (
                  <button
                    type="button"
                    onClick={() => setDraftVersion(device.latest_version!)}
                    className="rounded bg-white px-2 py-0.5 font-mono ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                  >
                    {device.latest_version}
                  </button>
                )}
                {device.history.slice(0, 2).map((h) => (
                  <button
                    key={h.version}
                    type="button"
                    onClick={() => setDraftVersion(h.version)}
                    className="rounded bg-white px-2 py-0.5 font-mono ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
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

        {/* Stable Health Error Banner */}
        {fwSupported && device.health?.status === "error" && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold">
                정식 펌웨어 파싱 점검 필요 (연속 {device.health.consecutive_failures}회 실패)
              </div>
              <div className="mt-0.5 break-all text-[11px] opacity-85">
                {device.health.error}
              </div>
            </div>
          </div>
        )}

        {/* Tags & Footer Actions */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {device.tags.map((tag) => {
              const meta = TAG_META[tag] || {
                label: tag,
                className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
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
            <button
              type="button"
              onClick={() => onOpenDetail(device)}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <Newspaper className="h-3 w-3" />
              뉴스 {relatedNewsCount} · 이슈 {relatedIssuesCount}
            </button>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {fwSupported && device.latest_version && !isSyncedToLatest && (
              <button
                type="button"
                onClick={() =>
                  onUpdateInstalled(device.id, device.latest_version!)
                }
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition active:scale-95 hover:bg-sky-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                업데이트 완료
              </button>
            )}
            {fwSupported && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                노트
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline Changelog Accordion */}
      {expanded && fwSupported && (
        <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              릴리즈 노트
            </span>
            {hasKoChangelog && (
              <button
                type="button"
                onClick={() =>
                  setLocalLang(effectiveLang === "ko" ? "original" : "ko")
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900"
              >
                <Languages className="h-3.5 w-3.5 text-sky-500" />
                {effectiveLang === "ko" ? "원문 보기" : "한국어 번역"}
              </button>
            )}
          </div>
          <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            {displayedChangelog || "제공된 릴리즈 노트가 없습니다."}
          </div>

          {device.history.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <History className="h-3.5 w-3.5" />
                이전 버전 히스토리 ({device.history.length})
              </div>
              <div className="space-y-1.5">
                {device.history.slice(0, 6).map((h) => (
                  <div
                    key={`${h.version}-${h.build ?? ""}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {h.version}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatShortDate(h.published_at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
