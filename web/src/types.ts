export type ThemeMode = "system" | "light" | "dark";
export type LangMode = "ko" | "original";
export type ActiveTab = "home" | "devices" | "news" | "issues" | "settings";

export type ProductLifecycle = "owned" | "watching" | "archived" | "untracked";
export type ReliabilityGrade = "S" | "A" | "B" | "C" | "D" | "U";
export type ConfidenceStatus =
  | "official"
  | "evidence_supported"
  | "independently_corroborated"
  | "unconfirmed"
  | "disputed"
  | "debunked"
  | "unknown";

export type HealthStatus =
  | "healthy"
  | "degraded"
  | "stale"
  | "unavailable"
  | "unsupported"
  | "error"
  | "disabled"
  | "unknown"
  | "ok";

export type SourceType =
  | "official"
  | "certification"
  | "technical_evidence"
  | "professional_media"
  | "tipster"
  | "community"
  | "social_media"
  | "manual";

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
  is_stale?: boolean;
}

export interface DeviceHealth {
  status: HealthStatus;
  detailed_status?: HealthStatus;
  last_checked_at: string | null;
  last_success_at: string | null;
  consecutive_failures: number;
  error: string | null;
}

export interface HealthEntry {
  id: string;
  name: string;
  category: string;
  status: HealthStatus;
  last_attempt_at: string | null;
  last_success_at: string | null;
  consecutive_failures: number;
  error_type: string | null;
  error_message: string | null;
  collected_count: number;
  rejected_count: number;
  response_time_ms: number | null;
  data_age_hours: number | null;
  source_type?: SourceType;
  country?: string;
  lang?: string;
  matched_count?: number;
}

export interface DeviceRecord {
  id: string;
  name: string;
  subtitle: string;
  brand?: string;
  product_family?: string;
  category: string;
  model_number?: string | null;
  region?: string | null;
  owned: boolean;
  lifecycle?: ProductLifecycle;
  firmware_supported?: boolean;
  aliases?: string[];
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
  beta_health?: HealthEntry | null;
  is_custom?: boolean;
}

export interface StatePayload {
  schema_version?: number;
  updated_at: string;
  summary: {
    total_devices: number;
    supported_firmware_devices?: number;
    healthy_devices: number;
    error_devices: number;
    new_releases_detected: number;
    translations_performed?: number;
  };
  devices: DeviceRecord[];
}

export interface ScoreBreakdown {
  relevance: number;
  impact: number;
  freshness: number;
  corroboration: number;
}

export interface NewsItem {
  id: string;
  schema_version?: number;
  title: string;
  title_ko: string | null;
  summary: string;
  summary_ko: string | null;
  url: string;
  canonical_url?: string;
  source: string;
  source_name?: string;
  source_id: string;
  source_type?: SourceType;
  country: string;
  lang: string;
  language?: string;
  published_at: string | null;
  collected_at?: string;
  matched_keywords: string[];
  brands?: string[];
  product_families?: string[];
  product_ids?: string[];
  topic_ids?: string[];
  event_types?: string[];
  relevance_tier?: string;
  is_personalized?: boolean;
  reliability_grade?: ReliabilityGrade;
  reliability_reason?: string;
  confidence_status?: ConfidenceStatus;
  importance_score?: number;
  score_breakdown?: ScoreBreakdown;
  original_source_url?: string | null;
  evidence_urls?: string[];
  independent_source_count?: number;
  related_article_count?: number;
  official_confirmation?: boolean;
  cluster_id?: string | null;
  is_manual?: boolean;
  note?: string;
}

export interface NewsPayload {
  schema_version?: number;
  updated_at: string;
  keywords: string[];
  total_items: number;
  personalized_count?: number;
  general_count?: number;
  feeds_health: HealthEntry[];
  items: NewsItem[];
}

export interface IssueRecord {
  id: string;
  title: string;
  title_ko: string | null;
  summary: string;
  summary_ko: string | null;
  product_ids: string[];
  topic_ids: string[];
  event_types: string[];
  article_ids: string[];
  article_count: number;
  unique_publisher_count: number;
  identified_original_source_count: number;
  independent_source_count: number;
  first_seen_at: string | null;
  last_seen_at: string | null;
  reliability_grade: ReliabilityGrade;
  confidence_status: ConfidenceStatus;
  importance_score: number;
  status: string;
  official_confirmation_url: string | null;
}

export interface IssuesPayload {
  schema_version: number;
  updated_at: string;
  total_issues: number;
  issues: IssueRecord[];
}

export interface BriefingPayload {
  schema_version: number;
  updated_at: string;
  counts: {
    owned_devices: number;
    watched_devices: number;
    security_updates: number;
    top_stories: number;
    unconfirmed_rumors: number;
    user_issues: number;
    health_warnings: number;
  };
  top_story_ids: string[];
  security_article_ids: string[];
  rumor_article_ids: string[];
  user_issue_ids: string[];
  warnings: Array<{
    id: string;
    name: string;
    category: string;
    status: HealthStatus;
    error_message: string | null;
  }>;
}

export interface HealthPayload {
  schema_version: number;
  updated_at: string;
  pipeline: {
    status: HealthStatus;
    duration_ms: number;
    status_counts: Record<string, number>;
  };
  translation: {
    status: HealthStatus;
    requests_made: number;
    cache_hits: number;
    failures: number;
  };
  firmware_stable: HealthEntry[];
  firmware_beta: HealthEntry[];
  news_sources: HealthEntry[];
}

export interface CustomProduct {
  id: string;
  manufacturer: string;
  name: string;
  category: string;
  model_number?: string;
  region?: string;
  lifecycle: ProductLifecycle;
  search_keywords: string[];
  aliases: string[];
  monitoring_types: string[];
}

export interface TopicConfig {
  id: string;
  name: string;
  name_ko?: string;
  terms: string[];
}

export interface SourceConfig {
  id: string;
  name: string;
  source_type: SourceType;
  adapter: string;
  url: string;
  country: string;
  lang: string;
  default_reliability: ReliabilityGrade;
  enabled: boolean;
  notes?: string;
  related_products?: string[];
}

export interface PreferencesConfig {
  schema_version: number;
  updated_at: string;
  owned_devices: string[];
  watchlist: string[];
  archived_devices: string[];
  custom_products: CustomProduct[];
  watched_topics: string[];
  enabled_sources: string[];
  preferred_sources?: string[];
  monitoring_types: Record<string, boolean>;
  notifications?: {
    firmware_stable: boolean;
    firmware_beta: boolean;
    security_updates: boolean;
    high_importance_issues: boolean;
    high_importance_threshold: number;
    source_failure_alert_after: number;
  };
}

export interface ManualClip {
  id: string;
  url: string;
  title: string;
  note: string;
  source_name: string;
  product_ids: string[];
  event_type: string;
  bookmarked: boolean;
  created_at: string;
}

export interface InstalledEntry {
  version: string;
  updatedAt: string;
}

export type InstalledVersionsMap = Record<string, InstalledEntry>;
