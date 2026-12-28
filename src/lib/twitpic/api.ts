import { API_BASE } from "./config";
import { voterId } from "./library";
import { contentParams, readSettings, type ContentChoice } from "./settings";
import type { FeedPage, Range, Sort, Video } from "./types";
import type { CoverNews, CoverWeather } from "../../../backend/twitpic-api/parse.ts";
import { sameScene, sameTitle, titleQuery } from "../../../backend/twitpic-api/parse.ts";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** "coins" (not enough), "cooldown", "budget" or "unpaid", when the server says why. */
    readonly code?: string,
    /** The wallet balance the server reported with the error, if any. */
    readonly balance?: number,
  ) {
    super(message);
  }
}

export function feedURL(p: {
  range: Range;
  sort: Sort;
  offset?: number;
  limit?: number;
  /** The viewer's content choice; their settings when left out. */
  content?: Content;
}): string {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "feed");
  u.searchParams.set("range", p.range);
  u.searchParams.set("sort", p.sort);
  u.searchParams.set("limit", String(p.limit ?? 30));
  u.searchParams.set("offset", String(p.offset ?? 0));
  withContent(u, p.content);
  return u.toString();
}

type Content = ContentChoice;

/** Adds the viewer's sensitive / 18+ choice to a GET URL (nothing for safe videos only). */
function withContent(u: URL, content: Content = readSettings()) {
  const c = contentParams(content);
  if (c.safe) u.searchParams.set("safe", c.safe);
  if (c.adult) u.searchParams.set("adult", c.adult);
  if (c.people) u.searchParams.set("people", c.people);
  if (c.memes) u.searchParams.set("memes", c.memes);
  if (c.violence) u.searchParams.set("violence", c.violence);
  if (c.ads) u.searchParams.set("ads", c.ads);
  if (c.pair) u.searchParams.set("pair", c.pair);
}

/** The same choice in a POST body: safe true / false / "only", adult "hide" / "show" / "only". */
function contentBody(content: Content = readSettings()) {
  return {
    safe: content.sensitive === "hide" ? true : content.sensitive === "show" ? false : "only",
    adult: content.adult,
  };
}

/**
 * The caller's signal plus a time limit, so a request that stalls (a phone between networks, a
 * source that never answers) ends with a TimeoutError instead of leaving a page waiting forever.
 */
function within(ms: number, signal?: AbortSignal): AbortSignal {
  const limit = AbortSignal.timeout(ms);
  if (!signal) return limit;
  const any = (AbortSignal as { any?: (s: AbortSignal[]) => AbortSignal }).any;
  if (any) return any([signal, limit]);
  const c = new AbortController();
  signal.addEventListener("abort", () => c.abort(signal.reason), { once: true });
  limit.addEventListener("abort", () => c.abort(limit.reason), { once: true });
  return c.signal;
}

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  // The Women / Men filter is checked against this browser's unlock, so it sends its wallet id.
  // The topic filters (Memes, Violence) are paid unlocks too.
  const headers: Record<string, string> = /[?&](people|memes|violence)=/.test(url)
    ? { "X-Twitpic-Device": voterId() }
    : {};
  const res = await fetch(url, { headers, ...(signal ? { signal } : {}) });
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !body)
    throw new ApiError(body?.error ?? `Request failed (${res.status})`, res.status);
  return body;
}

export const fetchFeed = (p: Parameters<typeof feedURL>[0], signal?: AbortSignal) =>
  get<FeedPage>(feedURL(p), signal);

/** POST to a coin action, as this browser's wallet (the same random id that votes use). */
async function post<T>(action: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", action);
  const res = await fetch(u.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Twitpic-Device": voterId() },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  const data = (await res.json().catch(() => null)) as
    (T & { error?: string; code?: string; balance?: number }) | null;
  if (!res.ok || !data)
    throw new ApiError(
      data?.error ?? `Request failed (${res.status})`,
      res.status,
      data?.code,
      data?.balance,
    );
  return data;
}

export type Pack = { id: string; coins: number; cents: number };
export type Wallet = {
  balance: number;
  /** Free searches left today in the pool everyone shares; after that a search costs a coin. */
  freeSearchesLeft: number;
  /** Ranking refreshes this browser has left free today; after that a refresh costs coins. */
  freeRefreshesLeft?: number;
  costs: {
    search: number;
    refresh: number;
    people?: number;
    memes?: number;
    violence?: number;
    ads?: number;
  };
  /** One-time features this browser has bought, e.g. ["people"]. */
  unlocks?: string[];
  packs: Pack[];
  refreshCooldownMin: number;
  payments: boolean;
  /** Free searches everyone shares each day. */
  freeSearchesPerDay?: number;
  /** This device's last 7 days of coin spending. */
  usage?: CoinUsage;
};
export type CoinUsage = {
  searches: number;
  refreshes: number;
  spent: number;
  perDay: number;
  lastTopUp: number;
};

export async function fetchWallet(signal?: AbortSignal): Promise<Wallet> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "wallet");
  const res = await fetch(u.toString(), {
    headers: { "X-Twitpic-Device": voterId() },
    ...(signal ? { signal } : {}),
  });
  const body = (await res.json().catch(() => null)) as (Wallet & { error?: string }) | null;
  if (!res.ok || !body) throw new ApiError(body?.error ?? "Couldn't load coins", res.status);
  return body;
}

/** Searches X for videos. Free while today's shared pool lasts, then 1 coin. */
export const searchVideos = (q: string, signal?: AbortSignal) =>
  post<{
    query: string;
    videos: Video[];
    balance: number;
    free: boolean;
    freeSearchesLeft: number;
  }>("search", { q, ...contentBody() }, within(12_000, signal));

/** Pulls a fresh ranking from X for everyone. Costs 2 coins. */
export const refreshRanking = (range: Range) =>
  post<{ refreshedAt: string | null; balance: number; free?: boolean; freeRefreshesLeft?: number }>(
    "refresh",
    { range, ...contentBody() },
  );

/** Starts Stripe Checkout for a coin pack; returns the page to send the buyer to. */
export const startCheckout = (pack: string) =>
  post<{ url: string }>("checkout", { pack, platform: "web" });

/** Adds the coins of a paid Checkout session to this browser's wallet (once). */
/** Buys a one-time feature (the Women / Men filter) with coins. */
export const unlockFeature = (feature: "people" | "memes" | "violence" | "ads") =>
  post<{ balance: number; unlocks: string[] }>("unlock", { feature });

export const claimCoins = (sessionId: string) =>
  post<{ balance: number; added: number }>("claim", { sessionId });

/** What's trending on X right now (worldwide), refreshed hourly by the server. Empty if unavailable. */
export async function fetchTopics(signal?: AbortSignal): Promise<string[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "topics");
  return (await get<{ topics: string[] }>(u.toString(), signal)).topics ?? [];
}

/** Autocomplete for the search field: past Xtube searches, then Google's. Free. */
export async function fetchSuggestions(q: string, signal?: AbortSignal): Promise<string[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "suggest");
  u.searchParams.set("q", q);
  return (await get<{ suggestions: string[] }>(u.toString(), signal)).suggestions ?? [];
}

export async function fetchVideo(id: string, signal?: AbortSignal): Promise<Video> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "video");
  u.searchParams.set("id", id);
  return (await get<{ video: Video }>(u.toString(), signal)).video;
}

export async function vote(id: string, voter: string, on: boolean): Promise<number> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "vote");
  const res = await fetch(u.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, voter, on }),
  });
  const body = (await res.json().catch(() => null)) as { votes?: number; error?: string } | null;
  if (!res.ok || typeof body?.votes !== "number")
    throw new ApiError(body?.error ?? "Vote failed", res.status);
  return body.votes;
}

/** Counts a site view (one per browser per video per day) for the admin center. Never throws. */
export function recordView(id: string): void {
  post("view", { id }).catch(() => {});
}

export type ForYouPage = {
  videos: Video[];
  /** False until this browser has engaged with something (the page is then plain trending). */
  personalized: boolean;
  refreshedAt: string | null;
  error: string | null;
};

/** This browser's "For you" page: stored videos it hasn't watched, ranked by what it engages with. */
export async function fetchForYou(
  p: { limit?: number; exclude?: string[] },
  signal?: AbortSignal,
): Promise<ForYouPage> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "foryou");
  u.searchParams.set("limit", String(p.limit ?? 20));
  withContent(u);
  if (p.exclude?.length) u.searchParams.set("exclude", p.exclude.slice(-300).join(","));
  const res = await fetch(u.toString(), {
    headers: { "X-Twitpic-Device": voterId() },
    ...(signal ? { signal } : {}),
  });
  const body = (await res.json().catch(() => null)) as (ForYouPage & { error?: string }) | null;
  if (!res.ok || !body) throw new ApiError(body?.error ?? "Couldn't load your feed", res.status);
  return body;
}

export type TasteEvent = {
  kind: "view" | "watch" | "skip" | "like" | "unlike" | "share" | "open_x" | "search";
  id?: string;
  value?: number;
  q?: string;
};

/** Sends engagement events. `keepalive` lets the request finish while the page closes. */
export async function sendEvents(events: TasteEvent[], keepalive = false): Promise<void> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "events");
  await fetch(u.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Twitpic-Device": voterId() },
    body: JSON.stringify({ events }),
    keepalive,
  });
}

/** Forgets what this browser watched and liked for "For you". */
export const resetTaste = () => post<{ ok: boolean }>("taste_reset", {});

/**
 * Tells the server how many seconds a feed video took to start playing, so slow starts on real
 * phones show in its logs. A beacon: it never delays anything, and a lost one doesn't matter.
 */
export function reportStart(video: Video, seconds: number, left = false): void {
  try {
    const u = new URL(API_BASE);
    u.searchParams.set("action", "perf");
    const host = new URL(video.video.url).host;
    const body = JSON.stringify({
      id: video.id,
      s: Math.round(seconds * 10) / 10,
      // The viewer swiped on before it started.
      left,
      host,
      w: video.video.width,
      h: video.video.height,
      ua: navigator.userAgent.slice(0, 160),
    });
    // text/plain needs no CORS preflight.
    navigator.sendBeacon?.(u.toString(), new Blob([body], { type: "text/plain" }));
  } catch {
    // Reporting is best effort.
  }
}

/** Where a full video comes from: it plays only in that site's own player (its embed URL). */
export type FullSource = "eporner" | "pornhub" | "redtube";

/** The site a full video comes from, for its credit link. */
export const FULL_SOURCES: Record<FullSource, { name: string; home: string }> = {
  eporner: { name: "eporner.com", home: "https://www.eporner.com/" },
  pornhub: { name: "pornhub.com", home: "https://www.pornhub.com/" },
  redtube: { name: "redtube.com", home: "https://www.redtube.com/" },
};

/** One full-length video from Eporner or Pornhub. */
export type FullVideo = {
  /** Eporner's id, "ph-" and Pornhub's viewkey, or "rt-" and RedTube's number. */
  id: string;
  source: FullSource;
  title: string;
  keywords: string[];
  views: number;
  lengthSec: number;
  length: string;
  thumb: string;
  embed: string;
  url: string;
  added: string;
  /** The video's real width over height when it isn't widescreen (its thumbnail is stretched to 16:9). */
  ratio?: number;
  /** How well liked it is, 0 to 1, when the source says. */
  rating?: number;
  /** The performers' names (lower case), when the source lists them. */
  performers?: string[];
};

export type FullOrder = "most-popular" | "latest" | "top-rated" | "top-weekly" | "relevant";

/** A page of full videos from Eporner and Pornhub, following the viewer's 18+ and pairing settings. */
/**
 * "Videos you might like" for a full video: picked by what the AI sees in its thumbnail and its
 * tags, ranked by this browser's taste (so it sends its device id).
 */
export async function fetchFullRelated(
  v: FullVideo,
  signal?: AbortSignal,
  page = 1,
): Promise<{ videos: FullVideo[]; seen?: string[] }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full_related");
  if (page > 1) u.searchParams.set("page", String(page));
  u.searchParams.set("id", v.id);
  // What the page shows of the video, for when its source can't be asked just now.
  u.searchParams.set("title", v.title.slice(0, 200));
  u.searchParams.set("kw", v.keywords.slice(0, 30).join(","));
  u.searchParams.set("thumb", v.thumb);
  if (v.performers?.length) u.searchParams.set("names", v.performers.join(","));
  withContent(u);
  // Pornhub's videos like it, from xtube.fit's own server (our backend doesn't ask Pornhub).
  const ph = new URL(u.toString());
  ph.searchParams.set("q", titleQuery(v.title) || v.keywords[0] || "");
  ph.searchParams.set("order", "relevant");
  ph.searchParams.set("page", String(page));
  const [res, fromPornhub] = await Promise.all([
    fetch(u.toString(), {
      headers: { "X-Twitpic-Device": voterId() },
      ...(signal ? { signal } : {}),
    }),
    fetchPornhub(ph, signal),
  ]);
  const body = (await res.json().catch(() => null)) as {
    videos?: FullVideo[];
    seen?: string[];
    error?: string;
  } | null;
  if (!res.ok || !body)
    throw new ApiError(body?.error ?? `Request failed (${res.status})`, res.status);
  // Never the video itself again, nor the same scene uploaded twice (here or elsewhere).
  const picks = (body.videos ?? []).filter((x) => x.id !== v.id && !sameScene(x, v));
  const extra = fromPornhub
    .filter(
      (x) =>
        x.id !== v.id &&
        !sameTitle(x.title, v.title) &&
        !sameScene(x, v) &&
        !picks.some((p) => p.id === x.id || sameScene(p, x)),
    )
    .slice(0, 8);
  return { videos: withEvery(picks, extra, 2), ...(body.seen ? { seen: body.seen } : {}) };
}

/** `extra` slotted in after every `n` of `main`, the rest of either at the end, each id once. */
function withEvery(main: FullVideo[], extra: FullVideo[], n: number): FullVideo[] {
  const out: FullVideo[] = [];
  const seen = new Set<string>();
  const add = (x: FullVideo | undefined) => {
    if (x && !seen.has(x.id)) {
      seen.add(x.id);
      out.push(x);
    }
  };
  let e = 0;
  main.forEach((x, i) => {
    add(x);
    if ((i + 1) % n === 0) add(extra[e++]);
  });
  while (e < extra.length) add(extra[e++]);
  return out;
}

/**
 * Pornhub's page of a search for this viewer, from xtube.fit's own server where Pornhub serves
 * them (empty elsewhere, on the server, and if it fails).
 */
export async function fetchPornhubPage(p: {
  q: string;
  order: FullOrder;
  page: number;
  pair?: string;
}): Promise<FullVideo[]> {
  const u = new URL(API_BASE);
  if (p.q) u.searchParams.set("q", p.q);
  u.searchParams.set("order", p.order);
  u.searchParams.set("page", String(p.page));
  withContent(u);
  if (p.pair) u.searchParams.set("pair", p.pair);
  return fetchPornhub(u);
}

/**
 * Full videos for For You, picked by this browser's taste (so it sends its device id), with the
 * week's most watched among them.
 */
export async function fetchFullForYou(
  page: number,
  signal?: AbortSignal,
): Promise<{ videos: FullVideo[]; page: number; more: boolean }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full_foryou");
  u.searchParams.set("page", String(page));
  withContent(u);
  const res = await fetch(u.toString(), {
    headers: { "X-Twitpic-Device": voterId() },
    ...(signal ? { signal } : {}),
  });
  const body = (await res.json().catch(() => null)) as {
    videos?: FullVideo[];
    page?: number;
    more?: boolean;
    error?: string;
  } | null;
  if (!res.ok || !body)
    throw new ApiError(body?.error ?? `Request failed (${res.status})`, res.status);
  return { videos: body.videos ?? [], page: body.page ?? page, more: body.more ?? false };
}

export async function fetchFull(
  p: { q: string; order: FullOrder; page: number },
  signal?: AbortSignal,
): Promise<{ videos: FullVideo[]; page: number; more: boolean; total?: number | null }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full");
  if (p.q) u.searchParams.set("q", p.q);
  u.searchParams.set("order", p.order);
  u.searchParams.set("page", String(p.page));
  withContent(u);
  // Pornhub's page too, from xtube.fit's own server, where Pornhub serves the viewer's state or
  // country (empty elsewhere, and if it fails): one from each source in turn.
  // Each source has a time limit; if one fails, the other's videos still show.
  const [ep, ph] = await Promise.all([
    get<{ videos: FullVideo[]; page: number; more: boolean; total?: number | null }>(
      u.toString(),
      within(10_000, signal),
    ).catch((e: unknown) => e as Error),
    fetchPornhub(u, signal),
  ]);
  if (ep instanceof Error) {
    if (!ph.length) throw ep;
    return { videos: ph, page: p.page, more: true };
  }
  return { ...ep, videos: interleave(ep.videos, ph) };
}

/** The full videos Xtube's own viewers watched most in a window (24h, 3d, 7d), most first. */
export async function fetchFullTop(
  range: "24h" | "3d" | "7d",
  signal?: AbortSignal,
): Promise<FullVideo[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full_top");
  u.searchParams.set("range", range);
  withContent(u);
  return (await get<{ videos: FullVideo[] }>(u.toString(), signal)).videos ?? [];
}

/**
 * Pornhub videos that wouldn't play for this visitor (their area, or embedding off), counted on
 * this device: after two, lists stop offering Pornhub to them for a day, so a tile always plays.
 */
const PH_MISS_KEY = "xtube.phMiss2";

export function notePornhubMiss() {
  try {
    const prev = JSON.parse(localStorage.getItem(PH_MISS_KEY) ?? "null") as {
      n: number;
      at: number;
    } | null;
    const fresh = prev && Date.now() - prev.at < 86_400_000;
    localStorage.setItem(
      PH_MISS_KEY,
      JSON.stringify({ n: (fresh ? prev.n : 0) + 1, at: Date.now() }),
    );
  } catch {
    /* storage blocked */
  }
}

function pornhubOff(): boolean {
  try {
    const m = JSON.parse(localStorage.getItem(PH_MISS_KEY) ?? "null") as {
      n: number;
      at: number;
    } | null;
    return !!m && m.n >= 2 && Date.now() - m.at < 86_400_000;
  } catch {
    return false;
  }
}

async function fetchPornhub(eporner: URL, signal?: AbortSignal): Promise<FullVideo[]> {
  if (typeof window === "undefined" || pornhubOff()) return [];
  try {
    const u = new URL("/api/ph", window.location.origin);
    for (const k of ["q", "order", "page", "pair", "adult"]) {
      const v = eporner.searchParams.get(k);
      if (v) u.searchParams.set(k, v);
    }
    const res = await fetch(u, { signal: within(6_000, signal) });
    if (!res.ok) return [];
    return ((await res.json()) as { videos?: FullVideo[] }).videos ?? [];
  } catch {
    return [];
  }
}

function interleave(a: FullVideo[], b: FullVideo[]): FullVideo[] {
  const seen = new Set<string>();
  const out: FullVideo[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    for (const v of [a[i], b[i]])
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
  return out;
}

export type { CoverNews, CoverWeather };

/** Weather near the viewer (by their time zone) and today's news, for the panic cover. */
export async function fetchCover(
  signal?: AbortSignal,
): Promise<{ weather?: CoverWeather; news?: CoverNews }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "cover");
  u.searchParams.set("tz", Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");
  const res = await fetch(u.toString(), signal ? { signal } : {});
  if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
  return (await res.json()) as { weather?: CoverWeather; news?: CoverNews };
}
