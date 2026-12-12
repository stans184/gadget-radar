import { useCallback, useEffect, useState } from "react";
import type { ManualClip } from "../types";

const READ_KEY = "gr_read_articles_v2";
const BOOKMARK_KEY = "gr_bookmarked_articles_v2";
const CLIPS_KEY = "gr_manual_clips_v2";

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function useReadingState() {
  const [readIds, setReadIds] = useState<string[]>(() => loadStringArray(READ_KEY));
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    loadStringArray(BOOKMARK_KEY)
  );
  const [manualClips, setManualClips] = useState<ManualClip[]>(() => {
    try {
      const raw = localStorage.getItem(CLIPS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ManualClip[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(readIds.slice(-500)));
    } catch {}
  }, [readIds]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARK_KEY, JSON.stringify(bookmarkedIds));
    } catch {}
  }, [bookmarkedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(CLIPS_KEY, JSON.stringify(manualClips));
    } catch {}
  }, [manualClips]);

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const toggleRead = useCallback((id: string) => {
    setReadIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const addManualClip = useCallback((clip: Omit<ManualClip, "id" | "created_at">) => {
    const entry: ManualClip = {
      ...clip,
      id: `manual-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
    };
    setManualClips((prev) => [entry, ...prev]);
    if (entry.bookmarked) {
      setBookmarkedIds((prev) => [...prev, entry.id]);
    }
    return entry;
  }, []);

  const removeManualClip = useCallback((id: string) => {
    setManualClips((prev) => prev.filter((c) => c.id !== id));
    setBookmarkedIds((prev) => prev.filter((x) => x !== id));
  }, []);

  return {
    readIds,
    bookmarkedIds,
    manualClips,
    markRead,
    toggleRead,
    toggleBookmark,
    addManualClip,
    removeManualClip,
  };
}
