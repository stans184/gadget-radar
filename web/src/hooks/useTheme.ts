import { useEffect, useState } from "react";
import type { ThemeMode } from "../types";

const STORAGE_KEY = "gfr_theme";

function getSystemDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(mode: ThemeMode) {
  const isDark = mode === "dark" || (mode === "system" && getSystemDark());
  document.documentElement.classList.toggle("dark", isDark);
  const meta = document.getElementById("theme-color-meta");
  if (meta) {
    meta.setAttribute("content", isDark ? "#0b1120" : "#f8fafc");
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
    return "system";
  });

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyTheme("system");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [theme]);

  const cycleTheme = () => {
    setThemeState((prev) =>
      prev === "system" ? "light" : prev === "light" ? "dark" : "system"
    );
  };

  return { theme, setTheme: setThemeState, cycleTheme };
}
