import { useSyncExternalStore } from "react";

/**
 * The panic cover: one tap hides the site behind a plain news and weather page. While it is up,
 * every video pauses, embedded players are taken off the page, and the tab's title and icon read
 * "Today". It stays up across back and forward; a tap anywhere on it brings the site back.
 */
let open = false;
const listeners = new Set<() => void>();
let saved: { title: string; icons: [HTMLLinkElement, string][] } | null = null;

/** A plain blue page-with-lines icon for the tab while the cover is up. */
const COVER_ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#3b7bd8"/><path d="M9 10h14M9 16h14M9 22h9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
  );

function set(next: boolean) {
  if (open === next) return;
  open = next;
  if (typeof document !== "undefined") {
    if (next) {
      document.querySelectorAll("video").forEach((v) => {
        v.pause();
        v.muted = true;
      });
      const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')];
      saved = { title: document.title, icons: icons.map((l) => [l, l.href]) };
      document.title = "Today";
      icons.forEach((l) => (l.href = COVER_ICON));
    } else if (saved) {
      document.title = saved.title;
      saved.icons.forEach(([l, href]) => (l.href = href));
      saved = null;
    }
  }
  listeners.forEach((l) => l());
}

export const openPanic = () => set(true);
export const closePanic = () => set(false);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Whether the panic cover is up. */
export const usePanic = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Whether a story's date ("Dec 22", the day Wikipedia's editors added it, in UTC) is within the
 * last 24 hours. A date later in the year than today is last year's.
 */
export function storyIsFresh(date: string | undefined, now = new Date()): boolean {
  const m = /^([A-Z][a-z]{2})[a-z]* (\d{1,2})$/.exec(date ?? "");
  const month = m ? MONTHS.indexOf(m[1]!) : -1;
  if (!m || month < 0) return false;
  let at = Date.UTC(now.getUTCFullYear(), month, Number(m[2]));
  if (at > now.getTime()) at = Date.UTC(now.getUTCFullYear() - 1, month, Number(m[2]));
  return now.getTime() - at < 24 * 3_600_000;
}
