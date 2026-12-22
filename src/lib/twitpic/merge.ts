import type { Video } from "./types";

/** How far back a video counts as already in the list: the app tells the server about this many. */
export const FEED_MEMORY = 300;

/** Merges a fresh page into the list on screen: keeps order of what's already shown, appends new ids. */
export function mergeFeed(current: Video[], incoming: Video[]): { list: Video[]; added: number } {
  // Only the videos the server was told about: one seen long before that may come back once
  // nothing unseen is left, rather than the feed stopping.
  const seen = new Set(current.slice(-FEED_MEMORY).map((v) => v.id));
  const fresh = incoming.filter((v) => !seen.has(v.id));
  const byId = new Map(incoming.map((v) => [v.id, v]));
  return { list: [...current.map((v) => byId.get(v.id) ?? v), ...fresh], added: fresh.length };
}
