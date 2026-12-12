import { useCallback, useEffect, useState } from "react";
import type { InstalledVersionsMap } from "../types";

const STORAGE_KEY = "gfr_installed_versions_v1";

export function useInstalledVersions() {
  const [installed, setInstalled] = useState<InstalledVersionsMap>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(installed));
    } catch {
      // Ignore storage quota errors
    }
  }, [installed]);

  const setDeviceVersion = useCallback((deviceId: string, version: string) => {
    const trimmed = version.trim();
    setInstalled((prev) => {
      if (!trimmed) {
        const next = { ...prev };
        delete next[deviceId];
        return next;
      }
      return {
        ...prev,
        [deviceId]: {
          version: trimmed,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const exportJson = useCallback(() => {
    return JSON.stringify(installed, null, 2);
  }, [installed]);

  const importJson = useCallback((raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "올바른 JSON 객체 형식이 아닙니다." };
      }
      const cleaned: InstalledVersionsMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === "object" && "version" in v && typeof v.version === "string") {
          cleaned[k] = {
            version: v.version.trim(),
            updatedAt:
              "updatedAt" in v && typeof v.updatedAt === "string"
                ? v.updatedAt
                : new Date().toISOString(),
          };
        }
      }
      setInstalled(cleaned);
      return { ok: true };
    } catch {
      return { ok: false, error: "JSON 파싱에 실패했습니다." };
    }
  }, []);

  const clearAll = useCallback(() => {
    setInstalled({});
  }, []);

  return {
    installed,
    setDeviceVersion,
    exportJson,
    importJson,
    clearAll,
  };
}
