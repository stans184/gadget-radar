import { useCallback, useEffect, useMemo, useState } from "react";
import yaml from "js-yaml";
import type {
  CustomProduct,
  PreferencesConfig,
  ProductLifecycle,
} from "../types";

const LOCAL_PREFS_KEY = "gr_preferences_local_v2";

export const DEFAULT_PREFERENCES: PreferencesConfig = {
  schema_version: 2,
  updated_at: new Date().toISOString(),
  owned_devices: [
    "iphone-16-pro",
    "galaxy-s26-ultra",
    "galaxy-z-fold-8",
    "nintendo-switch-1",
    "macbook-pro-m1",
  ],
  watchlist: [
    "galaxy-z-fold-9",
    "iphone-18-pro",
    "nintendo-switch-2",
    "playstation-5",
    "playstation-portal",
    "macbook-pro-next",
  ],
  archived_devices: [],
  custom_products: [],
  watched_topics: [
    "smartphone-security",
    "apple-secure-enclave",
    "samsung-knox-vault",
    "qualcomm-snapdragon",
    "apple-silicon",
    "oled",
    "camera-sensor",
    "battery-technology",
    "foldable-hinge",
    "on-device-ai",
  ],
  enabled_sources: [],
  preferred_sources: [],
  monitoring_types: {
    firmware_stable: true,
    firmware_beta: true,
    security_vulnerability: true,
    security_patch: true,
    product_announcement: true,
    product_release: true,
    hardware_specification: true,
    rumor: true,
    leak: true,
    benchmark: true,
    review: true,
    user_issue: true,
    known_defect: true,
    official_response: true,
    technology_trend: true,
  },
  notifications: {
    firmware_stable: true,
    firmware_beta: true,
    security_updates: true,
    high_importance_issues: true,
    high_importance_threshold: 75,
    source_failure_alert_after: 3,
  },
};

export function validatePreferencesObject(
  obj: unknown
): { ok: true; data: PreferencesConfig } | { ok: false; error: string } {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, error: "설정 데이터는 객체 형식이어야 합니다." };
  }
  const raw = obj as Record<string, unknown>;
  if (!Array.isArray(raw.owned_devices) || !Array.isArray(raw.watchlist)) {
    return {
      ok: false,
      error: "owned_devices와 watchlist 배열 필드가 필요합니다.",
    };
  }
  return {
    ok: true,
    data: {
      ...DEFAULT_PREFERENCES,
      ...(raw as Partial<PreferencesConfig>),
      schema_version: Number(raw.schema_version) || 2,
      updated_at:
        typeof raw.updated_at === "string"
          ? raw.updated_at
          : new Date().toISOString(),
      owned_devices: raw.owned_devices.map(String),
      watchlist: raw.watchlist.map(String),
      archived_devices: Array.isArray(raw.archived_devices)
        ? raw.archived_devices.map(String)
        : [],
      custom_products: Array.isArray(raw.custom_products)
        ? (raw.custom_products as CustomProduct[])
        : [],
      watched_topics: Array.isArray(raw.watched_topics)
        ? raw.watched_topics.map(String)
        : DEFAULT_PREFERENCES.watched_topics,
      enabled_sources: Array.isArray(raw.enabled_sources)
        ? raw.enabled_sources.map(String)
        : [],
      preferred_sources: Array.isArray(raw.preferred_sources)
        ? raw.preferred_sources.map(String)
        : [],
    },
  };
}

export function usePreferences(remotePrefs: PreferencesConfig | null) {
  const [localOverride, setLocalOverride] = useState<PreferencesConfig | null>(
    () => {
      try {
        const raw = localStorage.getItem(LOCAL_PREFS_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        const checked = validatePreferencesObject(parsed);
        return checked.ok ? checked.data : null;
      } catch {
        return null;
      }
    }
  );

  useEffect(() => {
    try {
      if (localOverride) {
        localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(localOverride));
      } else {
        localStorage.removeItem(LOCAL_PREFS_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [localOverride]);

  const effective = useMemo<PreferencesConfig>(
    () => localOverride ?? remotePrefs ?? DEFAULT_PREFERENCES,
    [localOverride, remotePrefs]
  );

  const hasLocalChanges = localOverride !== null;

  const updatePrefs = useCallback(
    (updater: (curr: PreferencesConfig) => PreferencesConfig) => {
      setLocalOverride((prev) => {
        const base = prev ?? remotePrefs ?? DEFAULT_PREFERENCES;
        return {
          ...updater(base),
          updated_at: new Date().toISOString(),
        };
      });
    },
    [remotePrefs]
  );

  const setProductLifecycle = useCallback(
    (productId: string, lifecycle: ProductLifecycle) => {
      updatePrefs((curr) => {
        const owned = curr.owned_devices.filter((id) => id !== productId);
        const watch = curr.watchlist.filter((id) => id !== productId);
        const archived = curr.archived_devices.filter((id) => id !== productId);
        if (lifecycle === "owned") owned.push(productId);
        else if (lifecycle === "watching") watch.push(productId);
        else if (lifecycle === "archived") archived.push(productId);

        const custom_products = curr.custom_products.map((cp) =>
          cp.id === productId ? { ...cp, lifecycle } : cp
        );
        return {
          ...curr,
          owned_devices: owned,
          watchlist: watch,
          archived_devices: archived,
          custom_products,
        };
      });
    },
    [updatePrefs]
  );

  const addCustomProduct = useCallback(
    (product: CustomProduct) => {
      updatePrefs((curr) => {
        const nextCustom = [
          ...curr.custom_products.filter((c) => c.id !== product.id),
          product,
        ];
        const owned = curr.owned_devices.filter((id) => id !== product.id);
        const watch = curr.watchlist.filter((id) => id !== product.id);
        const archived = curr.archived_devices.filter((id) => id !== product.id);
        if (product.lifecycle === "owned") owned.push(product.id);
        else if (product.lifecycle === "watching") watch.push(product.id);
        else if (product.lifecycle === "archived") archived.push(product.id);

        return {
          ...curr,
          owned_devices: owned,
          watchlist: watch,
          archived_devices: archived,
          custom_products: nextCustom,
        };
      });
    },
    [updatePrefs]
  );

  const removeCustomProduct = useCallback(
    (productId: string) => {
      updatePrefs((curr) => ({
        ...curr,
        owned_devices: curr.owned_devices.filter((id) => id !== productId),
        watchlist: curr.watchlist.filter((id) => id !== productId),
        archived_devices: curr.archived_devices.filter((id) => id !== productId),
        custom_products: curr.custom_products.filter((c) => c.id !== productId),
      }));
    },
    [updatePrefs]
  );

  const toggleTopic = useCallback(
    (topicId: string) => {
      updatePrefs((curr) => {
        const exists = curr.watched_topics.includes(topicId);
        return {
          ...curr,
          watched_topics: exists
            ? curr.watched_topics.filter((t) => t !== topicId)
            : [...curr.watched_topics, topicId],
        };
      });
    },
    [updatePrefs]
  );

  const toggleSourceEnabled = useCallback(
    (sourceId: string, allSourceIds: string[]) => {
      updatePrefs((curr) => {
        const base =
          curr.enabled_sources.length > 0 ? curr.enabled_sources : allSourceIds;
        const exists = base.includes(sourceId);
        return {
          ...curr,
          enabled_sources: exists
            ? base.filter((s) => s !== sourceId)
            : [...base, sourceId],
        };
      });
    },
    [updatePrefs]
  );

  const togglePreferredSource = useCallback(
    (sourceId: string) => {
      updatePrefs((curr) => {
        const list = curr.preferred_sources ?? [];
        const exists = list.includes(sourceId);
        return {
          ...curr,
          preferred_sources: exists
            ? list.filter((s) => s !== sourceId)
            : [...list, sourceId],
        };
      });
    },
    [updatePrefs]
  );

  const toggleMonitoringType = useCallback(
    (eventKey: string) => {
      updatePrefs((curr) => ({
        ...curr,
        monitoring_types: {
          ...curr.monitoring_types,
          [eventKey]: !(curr.monitoring_types[eventKey] ?? true),
        },
      }));
    },
    [updatePrefs]
  );

  const exportPreferencesYaml = useCallback(() => {
    return yaml.dump(effective, { lineWidth: 100, noRefs: true });
  }, [effective]);

  const exportPreferencesJson = useCallback(() => {
    return JSON.stringify(effective, null, 2);
  }, [effective]);

  const importPreferencesText = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = yaml.load(raw);
        const checked = validatePreferencesObject(parsed);
        if (!checked.ok) return checked;
        setLocalOverride(checked.data);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? `YAML/JSON 파싱 실패: ${err.message}`
              : "YAML/JSON 파싱 실패",
        };
      }
    },
    []
  );

  const resetLocalChanges = useCallback(() => {
    setLocalOverride(null);
  }, []);

  return {
    preferences: effective,
    hasLocalChanges,
    setProductLifecycle,
    addCustomProduct,
    removeCustomProduct,
    toggleTopic,
    toggleSourceEnabled,
    togglePreferredSource,
    toggleMonitoringType,
    exportPreferencesYaml,
    exportPreferencesJson,
    importPreferencesText,
    resetLocalChanges,
  };
}
