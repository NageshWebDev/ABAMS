import type { EmailTileIconStyle } from "../types";
import { resolveEmailIcon } from "./emailIconCatalog";

const STORAGE_KEY = "asset-builder-recent-email-icons";
const MAX_RECENT = 12;

export type RecentEmailIcon = {
  name: string;
  style: EmailTileIconStyle;
};

function readRaw(): RecentEmailIcon[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentEmailIcon =>
          !!item &&
          typeof item === "object" &&
          typeof (item as RecentEmailIcon).name === "string" &&
          ((item as RecentEmailIcon).style === "outline" ||
            (item as RecentEmailIcon).style === "solid") &&
          resolveEmailIcon((item as RecentEmailIcon).name) != null
      )
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function loadRecentEmailIcons(): RecentEmailIcon[] {
  return readRaw();
}

/** Prepend icon; dedupe by name+style. Persists to localStorage. */
export function pushRecentEmailIcon(
  entry: RecentEmailIcon
): RecentEmailIcon[] {
  if (!resolveEmailIcon(entry.name)) return readRaw();
  const next = [
    entry,
    ...readRaw().filter(
      (r) => !(r.name === entry.name && r.style === entry.style)
    ),
  ].slice(0, MAX_RECENT);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }
  return next;
}
