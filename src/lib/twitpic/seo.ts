import { API_BASE, BRAND } from "./config";
import { feedURL } from "./api";
import type { FeedPage, Range, Video } from "./types";
import {
  CATEGORIES,
  SEO_TOPICS,
  seoIndexable,
  type SeoTopic,
} from "../../../backend/twitpic-api/parse.ts";

export {
  SEO_TOPICS,
  seoIndexable,
  seoTopic,
  seoHandle,
  STARS,
  STAR_MIN_VIDEOS,
  CREATOR_MIN_VIDEOS,
  TREND_MIN_VIDEOS,
  starBySlug,
  isRemovedHandle,
  CATEGORIES,
  categoryBySlug,
  categoriesOf,
  relatedCategories,
} from "../../../backend/twitpic-api/parse.ts";
export type { Category } from "../../../backend/twitpic-api/parse.ts";
export type { SeoTopic };
export type { CreatorProfile } from "../../../backend/twitpic-api/parse.ts";
import type { CreatorProfile } from "../../../backend/twitpic-api/parse.ts";
export type { Star } from "../../../backend/twitpic-api/parse.ts";
import type { Star } from "../../../backend/twitpic-api/parse.ts";

/** The one address search engines should list; every other host points (or redirects) here. */
/** The site's address. A placeholder until the domain is chosen. */
export const SITE = "https://xtube.fit";

/**
 * A full video's title as words for its address ("The Busty Inked Ecuadorian" → "the-busty-inked-ecuadorian"),
 * cut at a word near 60 letters; empty when the title has no Latin letters or digits.
 */
export function watchSlug(title: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  let out = "";
  for (const w of words) {
    if (out && out.length + 1 + w.length > 60) break;
    out = out ? `${out}-${w}` : w.slice(0, 60);
  }
  return out;
}

/** The `/e/$id` part of a full video's address: its id, then its title's words ("RROB5osdldy-the-busty-inked-ecuadorian"). */
export function watchParam(v: { id: string; title: string }): string {
  const slug = watchSlug(v.title);
  return slug ? `${v.id}-${slug}` : v.id;
}

/** A full video's id from its address part, with or without the title's words ("ph-abc123-some-title" → "ph-abc123"). */
export function videoIdOf(param: string): string {
  return /^(?:ph-|rt-)?[A-Za-z0-9]+/.exec(param)?.[0] ?? param;
}

/** The name search engines should show for the site (instead of the domain's registrar). */
export const SITE_NAME = BRAND;

/**
 * schema.org WebSite for the home page. Google takes the site name in its results from this
 * (name, then alternateName), so it shows "Xtube" rather than the it.com registrar's name.
 */
export function webSite() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: ["Xtube", "X Tube", "Xtube videos", "xtube.fit"],
    description:
      "Xtube is back as a new site: free full-length porn videos in 80 categories and the hottest adult creators on X, ranked live.",
    url: `${SITE}/`,
    // The site's search, so Google can send a search straight to it.
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/** The canonical link for a path on SITE. */
export function canonical(path: string) {
  return { rel: "canonical", href: `${SITE}${path}` };
}

/** A JSON-LD block for head().scripts. "<" is escaped so a caption can't end the script. */
export function jsonLd(data: unknown) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

/** The post's text on one line, without the t.co link X adds to every post with media. */
export function plainText(v: Video): string {
  return v.text
    .replace(/https?:\/\/t\.co\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** A short, readable title for a video page: the caption's start, else who posted it. */
export function videoTitle(v: Video): string {
  const text = plainText(v);
  if (!text) return `Video by ${v.author.name} (@${v.author.handle})`;
  return text.length > 70 ? `${text.slice(0, 67).trimEnd()}…` : text;
}

export function compactCount(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** ISO 8601 duration ("PT1M5S") for a VideoObject. */
export function isoDuration(ms: number | null): string | undefined {
  if (!ms || ms <= 0) return undefined;
  const s = Math.round(ms / 1000);
  return `PT${Math.floor(s / 60)}M${s % 60}S`;
}

/** schema.org VideoObject for one video (only for indexable videos). */
export function videoObject(v: Video) {
  const text = plainText(v);
  const duration = isoDuration(v.video.durationMs);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: videoTitle(v),
    description: text || `A video by ${v.author.name} (@${v.author.handle}), trending on X.`,
    ...(v.video.poster ? { thumbnailUrl: [v.video.poster] } : {}),
    uploadDate: v.createdAt,
    ...(duration ? { duration } : {}),
    contentUrl: v.video.url,
    url: `${SITE}/v/${v.id}`,
    author: { "@type": "Person", name: v.author.name, url: `${SITE}/creator/${v.author.handle}` },
    interactionStatistic: [
      {
        "@type": "InteractionCounter",
        interactionType: { "@type": "WatchAction" },
        userInteractionCount: v.stats.views,
      },
      {
        "@type": "InteractionCounter",
        interactionType: { "@type": "LikeAction" },
        userInteractionCount: v.stats.likes,
      },
    ],
  };
}

/** schema.org ItemList of video pages, for the trending, topic and creator pages. */
export function itemList(name: string, path: string, videos: Video[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    url: `${SITE}${path}`,
    itemListElement: videos.map((v, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE}/v/${v.id}`,
      name: videoTitle(v),
    })),
  };
}

// ---- the pages ----

export type TrendingPeriod = "right-now" | "today" | "this-week";

export const TRENDING: Record<
  TrendingPeriod,
  { range: Range; label: string; heading: string; blurb: string }
> = {
  "right-now": {
    range: "live",
    label: "Right now",
    heading: "Viral videos on X right now",
    blurb:
      "The videos taking off on X in the last few hours, ranked by how fast they're spreading.",
  },
  today: {
    range: "24h",
    label: "Today",
    heading: "Most viral videos on X today",
    blurb:
      "The most viral videos posted on X in the last 24 hours, ranked and refreshed through the day.",
  },
  "this-week": {
    range: "7d",
    label: "This week",
    heading: "Most viral videos on X this week",
    blurb:
      "The week's most viral videos on X, ranked by likes, reposts and views over the last 7 days.",
  },
};

export function isTrendingPeriod(p: string): p is TrendingPeriod {
  return p in TRENDING;
}

async function getJSON<T>(url: string, timeoutMs = 8000): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Cloudflare's cache where the server runs (none in a browser or in development). */
const edgeCache = (): Cache | undefined =>
  (globalThis as { caches?: { default?: Cache } }).caches?.default;

/**
 * getJSON kept in Cloudflare's cache for `ttlSec` when `keep` accepts the answer: crawlers open
 * thousands of pages that ask the backend the same things, which would otherwise reach the video
 * sources each time until they refuse us.
 */
async function edgeJSON<T>(
  url: string,
  ttlSec: number,
  keep: (body: T) => boolean,
  timeoutMs = 8000,
): Promise<T> {
  const cache = edgeCache();
  const hit = cache ? await cache.match(url).catch(() => undefined) : undefined;
  if (hit) return (await hit.json()) as T;
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  const body = JSON.parse(text) as T;
  if (cache && keep(body)) {
    const copy = new Response(text, {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttlSec}` },
    });
    await cache.put(url, copy).catch(() => undefined);
  }
  return body;
}

/** A trending ranking, safe videos only (nothing sensitive or 18+), as search engines see it. */
export async function fetchTrending(period: TrendingPeriod): Promise<Video[]> {
  const url = feedURL({
    range: TRENDING[period].range,
    sort: "trending",
    limit: 60,
    content: { sensitive: "hide", adult: "hide" },
  });
  const page = await getJSON<FeedPage>(url);
  return page.videos.filter((v) => !v.sensitive && !v.adult && !v.suggestive);
}

export async function fetchTopicVideos(slug: string): Promise<Video[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "topic");
  u.searchParams.set("slug", slug);
  return (await getJSON<{ videos: Video[] }>(u.toString())).videos ?? [];
}

export type CreatorPageData = {
  videos: Video[];
  profile: CreatorProfile | null;
  related: { handle: string; name: string }[];
  topics: string[];
};

/** A creator page's videos, X profile, related creators and topic slugs; null if removed. */
export async function fetchCreator(handle: string): Promise<CreatorPageData | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "creator");
  u.searchParams.set("handle", handle);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  // 404: the creator was taken off the site.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = (await res.json()) as Partial<CreatorPageData>;
  return {
    videos: d.videos ?? [],
    profile: d.profile ?? null,
    related: d.related ?? [],
    topics: d.topics ?? [],
  };
}

/** schema.org ProfilePage for a creator page: who the page is about, from their X profile. */
export function profilePage(path: string, handle: string, profile: CreatorProfile | null) {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: `${SITE}${path}`,
    mainEntity: {
      "@type": "Person",
      name: profile?.name || `@${handle}`,
      alternateName: `@${handle}`,
      ...(profile?.bio ? { description: profile.bio } : {}),
      ...(profile?.avatar ? { image: profile.avatar } : {}),
      sameAs: [`https://x.com/${handle}`, ...(profile?.website ? [profile.website] : [])],
    },
  };
}

export type SitemapData = {
  videos: { id: string; at: string }[];
  /** Full videos' watch pages (/e/<id>). */
  full?: string[];
  /** Those videos' thumbnails and titles, listed as their pages' images (Google Images). */
  fullImages?: { id: string; thumb: string; title: string }[];
  creators: string[];
  topics: string[];
  trends?: string[];
  weeks?: string[];
  stars?: string[];
};

export type StarPage = { star: Star & { handle: string | null }; videos: Video[] };

/**
 * A performer's page: their own X account and its videos. `all` adds the 18+ ones, for the app to
 * show by the viewer's settings; without it, only what search engines may see. Null: unknown.
 */
export async function fetchStar(slug: string, all = false): Promise<StarPage | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "star");
  u.searchParams.set("slug", slug);
  if (all) u.searchParams.set("all", "1");
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as StarPage;
}

/** Performers whose account was found, with how many search-safe videos each has. */
export async function fetchStars(): Promise<(Star & { handle: string; videos: number })[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "stars");
  return (
    (await getJSON<{ stars?: (Star & { handle: string; videos: number })[] }>(u.toString()))
      .stars ?? []
  );
}

/** Weeks with a top-10 article, newest first (Mondays, YYYY-MM-DD). */
export async function fetchWeeks(): Promise<string[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "weeks");
  return (await getJSON<{ weeks?: string[] }>(u.toString())).weeks ?? [];
}

export type WeekArticle = {
  start: string;
  end: string;
  videos: Video[];
  baseline: { likeRate: number; repostRate: number; likes: number; count: number };
};

export async function fetchWeek(start: string): Promise<WeekArticle | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "week");
  u.searchParams.set("start", start);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as WeekArticle;
}

export type { SearchTrend } from "../../../backend/twitpic-api/parse.ts";
import type { SearchTrend } from "../../../backend/twitpic-api/parse.ts";
export type TrendSummary = SearchTrend & { videos: number };

/** Today's trending searches (Google Trends, US) and past ones that found videos on X. */
export async function fetchTrendsIndex(): Promise<{ today: TrendSummary[]; past: TrendSummary[] }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "trends");
  return getJSON(u.toString());
}

/** One trend with its safe X videos; null when there's no such trend. */
export async function fetchTrend(
  slug: string,
): Promise<{ trend: SearchTrend; videos: Video[] } | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "trend");
  u.searchParams.set("slug", slug);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { trend: SearchTrend; videos: Video[] };
}

/** "Dec 10, 2026" */
export function trendDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function fetchSitemapData(): Promise<SitemapData> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "seo");
  u.searchParams.set("kind", "sitemap");
  return getJSON<SitemapData>(u.toString());
}

/** The topics a video belongs to (for links from its page). */
export function topicsOf(v: Video): SeoTopic[] {
  return SEO_TOPICS.filter((t) => v.tags?.includes(t.tag));
}

/** "Viral animal videos" etc. */
export function topicHeading(t: SeoTopic): string {
  return `Viral ${t.name} videos on X`;
}

// ---- full videos (Eporner, Pornhub) ----

export type { FullVideo } from "./api";
import type { FullVideo } from "./api";

export { fullQueryFor } from "../../../backend/twitpic-api/parse.ts";
type FullPair = "straight" | "gay" | "lesbian" | "all";

/** Full videos for a server-rendered page (the default Straight filter unless a pairing is given). */
export async function fetchFullVideos(
  q: string,
  page = 1,
  pair: FullPair = "straight",
  /** How long to wait: a search no one has made yet has every thumbnail checked first. */
  timeoutMs = 8000,
): Promise<FullVideo[]> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full");
  if (q) u.searchParams.set("q", q);
  u.searchParams.set("order", "most-popular");
  u.searchParams.set("page", String(page));
  u.searchParams.set("adult", "show");
  u.searchParams.set("pair", pair);
  const body = await edgeJSON<{ videos?: FullVideo[] }>(
    u.toString(),
    1800,
    (b) => !!b.videos?.length,
    timeoutMs,
  );
  return body.videos ?? [];
}

/** One full video for its watch page; null once its source removed it (or it isn't safe to show). */
export async function fetchFullVideo(id: string): Promise<FullVideo | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full_one");
  u.searchParams.set("id", id);
  const url = u.toString();
  const hit = await edgeCache()
    ?.match(url)
    .catch(() => undefined);
  if (hit) return ((await hit.json()) as { video: FullVideo }).video;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  const video = (JSON.parse(text) as { video: FullVideo }).video;
  if (video)
    await edgeCache()
      ?.put(
        url,
        new Response(text, {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=1800" },
        }),
      )
      .catch(() => undefined);
  return video;
}

/**
 * A video to show in place of one its source no longer has: the same one at another source when
 * its title is known (the hint, or the server's list), else the closest match. Null if none.
 */
export async function fetchFullReplacement(
  id: string,
  hint: { title: string; kw: string[] } | null,
  pair?: string,
): Promise<FullVideo | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "full_replace");
  u.searchParams.set("id", id);
  if (hint?.title) u.searchParams.set("title", hint.title);
  if (hint?.kw.length) u.searchParams.set("kw", hint.kw.join(","));
  if (pair) u.searchParams.set("pair", pair);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { video?: FullVideo }).video ?? null;
}

/** Eporner's "added" time (Central European, no offset) as ISO 8601. */
function addedIso(added: string): string | undefined {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/.exec(added);
  return m ? `${m[1]}T${m[2]}+01:00` : undefined;
}

/** schema.org VideoObject for a full video's watch page: it plays from its source's embed. */
export function fullVideoObject(v: FullVideo) {
  const upload = addedIso(v.added);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: v.title,
    description: v.keywords.length
      ? `${v.title}. ${v.keywords.slice(0, 12).join(", ")}.`
      : `${v.title}. A full-length video.`,
    thumbnailUrl: [v.thumb],
    ...(upload ? { uploadDate: upload } : {}),
    ...(v.lengthSec > 0 ? { duration: isoDuration(v.lengthSec * 1000) } : {}),
    embedUrl: v.embed,
    url: `${SITE}/e/${watchParam(v)}`,
    interactionStatistic: {
      "@type": "InteractionCounter",
      interactionType: { "@type": "WatchAction" },
      userInteractionCount: v.views,
    },
  };
}

/** schema.org ItemList of full-video watch pages. */
export function fullItemList(name: string, path: string, videos: FullVideo[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    url: `${SITE}${path}`,
    itemListElement: videos.map((v, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE}/e/${watchParam(v)}`,
      name: v.title,
    })),
  };
}

// ---- GIFs (RedGIFs) ----

/** How a list of GIFs or photos is sorted: trending, the week's or month's top, all-time, newest. */
export type GifOrder = "trending" | "top7" | "top28" | "top" | "latest";
export const GIF_ORDERS: { value: GifOrder; label: string }[] = [
  { value: "trending", label: "Trending" },
  { value: "top7", label: "Top this week" },
  { value: "top28", label: "Top this month" },
  { value: "top", label: "All time" },
  { value: "latest", label: "Newest" },
];

/** GIFs (kind "g") or photos ("i") like one, by the tags they share, a page at a time. */
export async function fetchRedgifsRelated(
  id: string,
  kind: "g" | "i",
  page = 1,
): Promise<{ gifs: Gif[]; more: boolean }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "gif_related");
  u.searchParams.set("id", id);
  u.searchParams.set("kind", kind);
  u.searchParams.set("page", String(page));
  u.searchParams.set("adult", "show");
  return await getJSON<{ gifs: Gif[]; more: boolean }>(u.toString());
}

export type Gif = {
  id: string;
  poster: string;
  width: number;
  height: number;
  tags: string[];
  user: string;
  views: number;
  duration: number;
  /** The full-size picture (photos). */
  hd?: string;
};

/** Trending GIFs for a search (a category's words; empty for all), each checked by the backend. */
export async function fetchGifs(
  q: string,
  page = 1,
  order: GifOrder = "trending",
): Promise<{ gifs: Gif[]; more: boolean }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "gifs");
  if (q) u.searchParams.set("q", q);
  if (order !== "trending") u.searchParams.set("order", order);
  u.searchParams.set("page", String(page));
  u.searchParams.set("adult", "show");
  return await getJSON<{ gifs: Gif[]; more: boolean }>(u.toString());
}

/** One GIF; null when it's gone or not safe to show. */
export async function fetchGif(id: string): Promise<Gif | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "gif");
  u.searchParams.set("id", id);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { gif: Gif }).gif;
}

/** "Blowjob, Deepthroat GIF": a GIF's name from its first tags. */
export function gifTitle(g: Gif): string {
  const tags = g.tags.slice(0, 3).join(", ");
  return tags ? `${tags} GIF` : "Porn GIF";
}

// ---- photos (RedGIFs' photo posts) ----

/** A RedGIFs photo: the same shape as a GIF, with its full-size picture in `hd`. */
export type Photo = Gif;

/** Trending photos for a search (a category's words; empty for all), each checked by the backend. */
export async function fetchPhotos(
  q: string,
  page = 1,
  order: GifOrder = "trending",
): Promise<{ photos: Photo[]; more: boolean }> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "photos");
  if (q) u.searchParams.set("q", q);
  if (order !== "trending") u.searchParams.set("order", order);
  u.searchParams.set("page", String(page));
  u.searchParams.set("adult", "show");
  return await getJSON<{ photos: Photo[]; more: boolean }>(u.toString());
}

/** One photo; null when it's gone or not safe to show. */
export async function fetchPhoto(id: string): Promise<Photo | null> {
  const u = new URL(API_BASE);
  u.searchParams.set("action", "photo");
  u.searchParams.set("id", id);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { photo: Photo }).photo;
}

/** "Redhead, Tattoo nude photo": a photo's name from its first tags. */
export function photoTitle(g: Photo): string {
  const tags = g.tags.slice(0, 3).join(", ");
  return tags ? `${tags} nude photo` : "Nude photo";
}

/** The category a GIF's or photo's tags name, for its related pictures and links. */
export function categoryOfTags(tags: string[]) {
  const set = new Set(tags.map((t) => t.toLowerCase()));
  return CATEGORIES.find((c) => set.has(c.name.toLowerCase()) || set.has(c.q.toLowerCase()));
}
