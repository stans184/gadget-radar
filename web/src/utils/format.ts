import type {
  ConfidenceStatus,
  DeviceRecord,
  HealthStatus,
  InstalledVersionsMap,
  ReliabilityGrade,
} from "../types";

export type DeviceStatus =
  | "needs_update"
  | "error"
  | "recent"
  | "up_to_date"
  | "unsupported"
  | "unset";

export function normalizeVersion(v: string | null | undefined): string {
  if (!v) return "";
  return v.trim().replace(/^v(?=\d)/i, "").toLowerCase();
}

function parseCoreVersionTuple(version: string): number[] | null {
  const cleaned = version.trim().replace(/^v/i, "");
  if (/^[A-Z]\d{3}[A-Z]/.test(version.trim())) return null;
  const core = cleaned.split(/[\s\-_]?(?:beta|rc|alpha|preview)\b/i)[0];
  const nums = core.match(/\d+/g);
  if (!nums) return null;
  return nums.slice(0, 5).map((n) => Number.parseInt(n, 10));
}

export function compareVersions(
  a: string | null | undefined,
  b: string | null | undefined
): number | null {
  if (!a || !b) return null;
  const na = normalizeVersion(a);
  const nb = normalizeVersion(b);
  if (na === nb) return 0;
  const ta = parseCoreVersionTuple(a);
  const tb = parseCoreVersionTuple(b);
  if (ta && tb) {
    const len = Math.max(ta.length, tb.length);
    for (let i = 0; i < len; i++) {
      const va = ta[i] ?? 0;
      const vb = tb[i] ?? 0;
      if (va < vb) return -1;
      if (va > vb) return 1;
    }
    const aBeta = /\b(beta|rc|alpha|preview)\b/i.test(na);
    const bBeta = /\b(beta|rc|alpha|preview)\b/i.test(nb);
    if (aBeta !== bBeta) return aBeta ? -1 : 1;
    return 0;
  }
  return null;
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
  if (device.firmware_supported === false || device.health?.status === "unsupported") {
    return "unsupported";
  }

  const installed = installedMap[device.id]?.version;
  const latest = device.latest_version;
  const betaVer = showBeta ? device.beta?.version : null;

  if (installed && latest) {
    const normInst = normalizeVersion(installed);
    const matchesStable = normInst === normalizeVersion(latest);
    const matchesBeta = betaVer ? normInst === normalizeVersion(betaVer) : false;
    const cmp = compareVersions(installed, latest);
    const isAheadOrEqual = cmp !== null && cmp >= 0;

    if (!matchesStable && !matchesBeta && !isAheadOrEqual) {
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
  unsupported: 5,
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
    if (a.owned !== b.owned) return a.owned ? -1 : 1;
    const ta = a.published_at ? Date.parse(a.published_at) : 0;
    const tb = b.published_at ? Date.parse(b.published_at) : 0;
    return tb - ta;
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "게시 시각 미확인";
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

export const COUNTRY_META: Record<
  string,
  { flag: string; label: string; region: string }
> = {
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

export const TAG_META: Record<string, { label: string; className: string }> = {
  Security: {
    label: "보안",
    className: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  Fix: {
    label: "버그 수정",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  "New Feature": {
    label: "신기능",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  Beta: {
    label: "Beta",
    className: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
};

export const RELIABILITY_META: Record<
  ReliabilityGrade,
  { label: string; className: string }
> = {
  S: {
    label: "S · 공식",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
  },
  A: {
    label: "A · 증거",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
  },
  B: {
    label: "B · 매체",
    className: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35",
  },
  C: {
    label: "C · 비공식",
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
  },
  D: {
    label: "D · 커뮤니티",
    className: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35",
  },
  U: {
    label: "U · 미확인",
    className: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30",
  },
};

export const CONFIDENCE_LABELS: Record<ConfidenceStatus, string> = {
  official: "공식 확인",
  evidence_supported: "증거 확인",
  independently_corroborated: "독립 교차확인",
  unconfirmed: "미확인",
  disputed: "논란 중",
  debunked: "사실 아님",
  unknown: "확인 불가",
};

export const EVENT_LABELS: Record<string, string> = {
  firmware_stable: "정식 펌웨어",
  firmware_beta: "베타 펌웨어",
  security_vulnerability: "보안 취약점",
  security_patch: "보안 패치",
  product_announcement: "공식 발표",
  product_release: "제품 출시",
  hardware_specification: "하드웨어 스펙",
  rumor: "루머",
  leak: "유출",
  benchmark: "벤치마크",
  review: "리뷰",
  user_issue: "사용자 이슈",
  known_defect: "결함 제보",
  official_response: "공식 대응",
  technology_trend: "기술 동향",
};

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  official: "제조사 공식",
  certification: "인증기관",
  technical_evidence: "기술 검증",
  professional_media: "IT 전문매체",
  tipster: "팁스터·블로그",
  community: "커뮤니티",
  social_media: "SNS",
  manual: "수동 클리핑",
};

export const HEALTH_STATUS_META: Record<
  HealthStatus,
  { label: string; className: string }
> = {
  healthy: { label: "정상", className: "text-emerald-600 dark:text-emerald-400" },
  ok: { label: "정상", className: "text-emerald-600 dark:text-emerald-400" },
  degraded: { label: "저하", className: "text-amber-600 dark:text-amber-400" },
  stale: { label: "오래됨(Stale)", className: "text-amber-600 dark:text-amber-400" },
  unavailable: { label: "제한/미설정", className: "text-orange-600 dark:text-orange-400" },
  unsupported: { label: "미지원", className: "text-slate-500 dark:text-slate-400" },
  error: { label: "오류", className: "text-rose-600 dark:text-rose-400" },
  disabled: { label: "비활성", className: "text-slate-400" },
  unknown: { label: "미확인", className: "text-slate-400" },
};

export function hasDistinctKoreanTranslation(
  original: string | null | undefined,
  korean: string | null | undefined
): boolean {
  if (!original || !korean) return false;
  return original.trim() !== korean.trim();
}

export function buildGoogleTranslatePageUrl(targetUrl: string): string {
  const encoded = encodeURIComponent(targetUrl.trim());
  return `https://translate.google.com/translate?sl=auto&tl=ko&hl=ko&u=${encoded}`;
}
