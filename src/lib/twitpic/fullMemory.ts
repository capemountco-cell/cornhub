import type { FullVideo } from "./api";

/**
 * The title and tags of full videos this viewer opened, by id, so that one its source has since
 * removed can be found again (at the other source) or stood in for by a close match.
 */
type Hint = { title: string; kw: string[] };

const KEY = "twitpic.fullSeen.v1";
const MAX = 300;

function read(): Record<string, Hint> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Hint>;
  } catch {
    return {};
  }
}

export function rememberFull(v: FullVideo) {
  try {
    const all = read();
    delete all[v.id];
    all[v.id] = { title: v.title, kw: v.keywords.slice(0, 6) };
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - MAX))) delete all[id];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // No storage (private mode, server): the server's own list is the fallback.
  }
}

export function rememberedFull(id: string): Hint | null {
  try {
    return read()[id] ?? null;
  } catch {
    return null;
  }
}
