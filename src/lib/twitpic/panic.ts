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
