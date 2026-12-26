import type { FullVideo } from "./api";
import { sameScene, sameTitle } from "../../../backend/twitpic-api/parse.ts";

/**
 * Lists mix full-length videos (Eporner, Pornhub: hundreds of thousands of them, free to show)
 * with the site's own videos from X (each costs API credits to find): a full video first, then
 * every other one. When one kind runs out, the rest of the other follows.
 */
export type Mixed<O, F> = { kind: "own"; video: O; index: number } | { kind: "full"; video: F };

export function everyOther<O, F>(
  own: readonly O[],
  full: readonly F[],
  /** Full videos placed before each of the site's own (2 on New: the newest uploads lead). */
  fullPerOwn = 1,
): Mixed<O, F>[] {
  const out: Mixed<O, F>[] = [];
  let f = 0;
  for (let i = 0; i < own.length || f < full.length; i++) {
    for (let k = 0; k < fullPerOwn && f < full.length; k++)
      out.push({ kind: "full", video: full[f++]! });
    if (i < own.length) out.push({ kind: "own", video: own[i]!, index: i });
  }
  return out;
}

/**
 * Full videos from every loaded page (several sources mixed), most viewed first, all the way down.
 * Each source lists its own most viewed first, so a video is shown only once no video still to
 * come from any source can have more views: at least the fewest views each source had on the last
 * page (a source missing from it has no more). With no more pages, all of them.
 */
export function inViewOrder<F extends { id: string; views: number; source: string }>(
  pages: readonly (readonly F[])[],
  more: boolean,
): F[] {
  const seen = new Set<string>();
  const all = pages.flat().filter((v) => !seen.has(v.id) && !!seen.add(v.id));
  all.sort((a, b) => b.views - a.views);
  const last = pages[pages.length - 1];
  if (!more || !last?.length) return all;
  const least = new Map<string, number>();
  for (const v of last) least.set(v.source, Math.min(least.get(v.source) ?? Infinity, v.views));
  const bar = Math.max(...least.values());
  return all.filter((v) => v.views >= bar);
}

/**
 * The videos added in the last `hours`, best first by `by` (views or rating). Too few in the window
 * (a source that puts older videos in its weekly top): the whole list in that order instead.
 */
export function inWindow<F extends { id: string; added: string; views: number; rating?: number }>(
  list: readonly F[],
  hours: number,
  by: "views" | "rating",
  now = Date.now(),
  least = 8,
): F[] {
  const seen = new Set<string>();
  const all = list.filter((v) => !seen.has(v.id) && !!seen.add(v.id));
  const score = (v: F) => (by === "views" ? v.views : (v.rating ?? 0));
  all.sort((a, b) => score(b) - score(a));
  const since = now - hours * 3_600_000;
  const recent = all.filter((v) => {
    const t = Date.parse(v.added.replace(" ", "T") + (v.added.includes("Z") ? "" : "Z"));
    return Number.isFinite(t) && t >= since;
  });
  return recent.length >= least ? recent : all;
}

/**
 * The list without repeats: a video once, and one copy of a video uploaded twice (near the same
 * title, or the same scene under another title).
 */
export function withoutRepeats(
  list: readonly FullVideo[],
  before: readonly FullVideo[] = [],
): FullVideo[] {
  const kept: FullVideo[] = [];
  const ids = new Set(before.map((v) => v.id));
  for (const v of list) {
    if (ids.has(v.id)) continue;
    const dupe = (o: FullVideo) => sameTitle(o.title, v.title) || sameScene(o, v);
    if (kept.some(dupe) || before.some(dupe)) continue;
    ids.add(v.id);
    kept.push(v);
  }
  return kept;
}
