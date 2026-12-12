export type ThemeMode = "system" | "light" | "dark";
export type LangMode = "ko" | "original";
export type ActiveTab = "firmware" | "news" | "settings";

export interface ReleaseHistoryItem {
  version: string;
  published_at: string | null;
  url: string | null;
  title: string;
  changelog: string;
  changelog_ko: string | null;
  build: string | null;
  is_prerelease: boolean;
  tags: string[];
}

export interface BetaRelease extends ReleaseHistoryItem {
  checked_at?: string | null;
}

export interface DeviceHealth {
  status: "ok" | "error";
  last_checked_at: string | null;
  last_success_at: string | null;
  consecutive_failures: number;
  error: string | null;
}

export interface DeviceRecord {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  owned: boolean;
  adapter: string;
  source: string;
  latest_version: string | null;
  build: string | null;
  published_at: string | null;
  release_url: string | null;
  title: string;
  changelog: string;
  changelog_ko: string | null;
  is_prerelease: boolean;
  tags: string[];
  history: ReleaseHistoryItem[];
  beta: BetaRelease | null;
  health: DeviceHealth;
}

export interface StatePayload {
  updated_at: string;
  summary: {
    total_devices: number;
    healthy_devices: number;
    error_devices: number;
    new_releases_detected: number;
    translations_performed?: number;
  };
  devices: DeviceRecord[];
}

export interface FeedHealth {
  id: string;
  name: string;
  country: string;
  lang: string;
  status: "ok" | "error";
  matched_count: number;
  checked_at: string;
  error: string | null;
}

export interface NewsItem {
  id: string;
  title: string;
  title_ko: string | null;
  summary: string;
  summary_ko: string | null;
  url: string;
  source: string;
  source_id: string;
  country: string;
  lang: string;
  published_at: string;
  matched_keywords: string[];
}

export interface NewsPayload {
  updated_at: string;
  keywords: string[];
  total_items: number;
  feeds_health: FeedHealth[];
  items: NewsItem[];
}

export interface InstalledEntry {
  version: string;
  updatedAt: string;
}

export type InstalledVersionsMap = Record<string, InstalledEntry>;
