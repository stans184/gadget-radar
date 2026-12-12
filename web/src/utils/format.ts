import type { DeviceRecord, InstalledVersionsMap } from "../types";

export type DeviceStatus =
  | "needs_update"
  | "error"
  | "recent"
  | "up_to_date"
  | "unset";

export function normalizeVersion(v: string | null | undefined): string {
  if (!v) return "";
  return v.trim().replace(/^v(?=\d)/i, "").toLowerCase();
}

export function isWithinDays(iso: string | null | undefined, days: number): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= days * 24 * 60 * 60 * 1000;
}

export function getDeviceStatus(
  device: DeviceRecord,
  installedMap: InstalledVersionsMap,
  showBeta: boolean
): DeviceStatus {
  const installed = installedMap[device.id]?.version;
  const latest = device.latest_version;
  const betaVer = showBeta ? device.beta?.version : null;

  if (installed && latest) {
    const normInst = normalizeVersion(installed);
    const matchesStable = normInst === normalizeVersion(latest);
    const matchesBeta = betaVer ? normInst === normalizeVersion(betaVer) : false;
    if (!matchesStable && !matchesBeta) {
      return "needs_update";
    }
    if (device.health?.status === "error") {
      return "error";
    }
    return "up_to_date";
  }

  if (device.health?.status === "error") {
    return "error";
  }

  if (
    isWithinDays(device.published_at, 7) ||
    (showBeta && isWithinDays(device.beta?.published_at, 7))
  ) {
    return "recent";
  }

  return "unset";
}

const STATUS_PRIORITY: Record<DeviceStatus, number> = {
  needs_update: 0,
  error: 1,
  recent: 2,
  up_to_date: 3,
  unset: 4,
};

export function sortDevicesActionFirst(
  devices: DeviceRecord[],
  installedMap: InstalledVersionsMap,
  showBeta: boolean
): DeviceRecord[] {
  return [...devices].sort((a, b) => {
    const sa = STATUS_PRIORITY[getDeviceStatus(a, installedMap, showBeta)];
    const sb = STATUS_PRIORITY[getDeviceStatus(b, installedMap, showBeta)];
    if (sa !== sb) return sa - sb;

    // Owned devices first inside same priority bucket
    if (a.owned !== b.owned) return a.owned ? -1 : 1;

    // Most recently published first
    const ta = a.published_at ? Date.parse(a.published_at) : 0;
    const tb = b.published_at ? Date.parse(b.published_at) : 0;
    return tb - ta;
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "날짜 정보 없음";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;

  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "방금 전";
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}일 전`;
  return formatShortDate(iso);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul",
  }).format(d);
}

export function formatKstDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(d);
}

export const COUNTRY_META: Record<string, { flag: string; label: string; region: string }> = {
  US: { flag: "🇺🇸", label: "미국", region: "Global" },
  UK: { flag: "🇬🇧", label: "영국", region: "Global" },
  NL: { flag: "🇳🇱", label: "네덜란드", region: "Global" },
  BG: { flag: "🇧🇬", label: "글로벌", region: "Global" },
  KR: { flag: "🇰🇷", label: "한국", region: "KR" },
  JP: { flag: "🇯🇵", label: "일본", region: "JP" },
  DE: { flag: "🇩🇪", label: "독일", region: "EU" },
  CN: { flag: "🇨🇳", label: "중국", region: "CN" },
};

export function getCountryMeta(code: string) {
  return COUNTRY_META[code] || { flag: "🌐", label: code, region: "Global" };
}

export const TAG_META: Record<
  string,
  { label: string; className: string }
> = {
  Security: {
    label: "보안",
    className:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  Fix: {
    label: "버그 수정",
    className:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  "New Feature": {
    label: "신기능",
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  Beta: {
    label: "Beta",
    className:
      "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
};

export function hasDistinctKoreanTranslation(
  original: string | null | undefined,
  korean: string | null | undefined
): boolean {
  if (!original || !korean) return false;
  return original.trim() !== korean.trim();
}
