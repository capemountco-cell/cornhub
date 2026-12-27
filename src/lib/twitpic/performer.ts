import { createServerFn } from "@tanstack/react-start";
import type { Performer } from "./performers.server";

export type { Performer };

/** One performer's facts for their page (null: not on the list). */
export const getPerformer = createServerFn({ method: "GET" })
  .validator((slug: string) => {
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw new Error("Bad slug");
    return slug;
  })
  .handler(async ({ data: slug }): Promise<Performer | null> => {
    const { performerWithNews } = await import("./performers.server");
    return performerWithNews(slug);
  });

/**
 * Their picture for a tribute: their Pornhub profile's (the avatar it shows), else their English
 * Wikipedia article's lead photo. Read at the edge, where both answer; null when neither has one
 * or can be reached in time (the page then shows their most watched video's picture).
 */
export const getPortrait = createServerFn({ method: "GET" })
  .validator((slug: string) => {
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw new Error("Bad slug");
    return slug;
  })
  .handler(async ({ data: slug }): Promise<string | null> => {
    const ph = await pornhubPortrait(slug);
    if (ph) return ph;
    const { performerWithNews } = await import("./performers.server");
    const wiki = (await performerWithNews(slug))?.wiki;
    return wiki ? await wikiPortrait(wiki) : null;
  });

async function pornhubPortrait(slug: string): Promise<string | null> {
  // Pornhub turns a request away now and then: a second try.
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(`https://www.pornhub.com/pornstar/${slug}`, {
        headers: { "user-agent": "Mozilla/5.0", "accept-language": "en-US" },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const src = portraitIn(await res.text());
      // Pornhub's stand-in for a performer with no picture of their own.
      return src && !src.includes("/default/") ? src : null;
    } catch {
      // tried again below
    }
  }
  return null;
}

/** The lead photo of an English Wikipedia article, 320 px wide, when it has one. */
async function wikiPortrait(title: string): Promise<string | null> {
  try {
    const u = new URL("https://en.wikipedia.org/w/api.php");
    u.search = new URLSearchParams({
      action: "query",
      prop: "pageimages",
      piprop: "thumbnail",
      pithumbsize: "320",
      redirects: "1",
      format: "json",
      titles: title,
    }).toString();
    const res = await fetch(u, {
      headers: { "user-agent": "Xtube/1.0 (https://xtube.fit)" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return wikiImageIn(await res.json());
  } catch {
    return null;
  }
}

/** The thumbnail in a Wikipedia pageimages answer (a picture on Wikimedia's own servers only). */
export function wikiImageIn(body: unknown): string | null {
  const pages = (
    body as { query?: { pages?: Record<string, { thumbnail?: { source?: unknown } }> } }
  )?.query?.pages;
  for (const page of Object.values(pages ?? {})) {
    const src = page?.thumbnail?.source;
    if (typeof src === "string" && /^https:\/\/upload\.wikimedia\.org\//.test(src)) return src;
  }
  return null;
}

/**
 * The performer's picture on their Pornhub page. A claimed profile has it as the avatar
 * (`id="getAvatar"`); an unclaimed one (often a performer who has died) in its header's
 * `thumbImage` box.
 */
export function portraitIn(html: string): string | null {
  return (
    /id="getAvatar"[^>]*\ssrc="(https:\/\/ei\.phncdn\.com\/[^"]+\.jpg)"/.exec(html)?.[1] ??
    /class="thumbImage">\s*<img src="(https:\/\/ei\.phncdn\.com\/[^"]+\.jpg)"/.exec(html)?.[1] ??
    null
  );
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;

/** Compilations and best-ofs, which list everyone who appears for a moment. */
const COMPILATION =
  /\b(compilation|compilations|best of|classics|vol\.?\s*\d|part \d+.*finishes|pmv|hmv|video wall)\b/i;

/**
 * Whether a video is theirs: their full name in its title, or the source listing them as one of at
 * most three performers in a scene that isn't a compilation. A name only among its tags doesn't
 * count: sites tag compilations and look-alikes with every name in them.
 */
export function isTheirs(name: string, v: { title: string; performers?: string[] }): boolean {
  const n = words(name).trim();
  if (!n) return false;
  if (words(v.title).includes(` ${n} `)) return !COMPILATION.test(v.title);
  const listed = v.performers ?? [];
  return (
    listed.length > 0 &&
    listed.length <= 3 &&
    listed.some((p) => words(p).trim() === n) &&
    !COMPILATION.test(v.title)
  );
}

/** "March 3, 2024" from "2024-03-03"; the year alone when that's all there is. */
export function longDate(d: string | null): string | null {
  if (!d || d === "?") return null;
  // "2026-12": the month a death was reported, before its day is known.
  if (/^\d{4}-\d{2}$/.test(d))
    return new Date(`${d}-15T12:00:00Z`).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const t = new Date(`${d}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return d.slice(0, 4);
  return t.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** "Mar 3, 2024" from "2024-03-03" (short, to sit under a name); the year alone when that's all. */
export function shortDate(d: string | null): string | null {
  if (!d || d === "?") return null;
  // "2026-12": the month a death was reported, before its day is known.
  if (/^\d{4}-\d{2}$/.test(d))
    return new Date(`${d}-15T12:00:00Z`).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const t = new Date(`${d}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return d.slice(0, 4);
  return t.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export type PerformerLink = { slug: string; name: string; died: string | null };

/**
 * Lists for the performers directory: the most filmed, those who died (most recent first), or
 * everyone under one letter ("0" for names that start with a digit).
 */
export const listPerformers = createServerFn({ method: "GET" })
  .validator((which: string) => {
    if (!/^(top|memory|[a-z0])$/.test(which)) throw new Error("Bad list");
    return which;
  })
  .handler(async ({ data: which }): Promise<PerformerLink[]> => {
    const { allPerformersWithNews } = await import("./performers.server");
    const all = await allPerformersWithNews();
    const link = (p: (typeof all)[number]): PerformerLink => ({
      slug: p.slug,
      name: p.name,
      died: p.died,
    });
    if (which === "top")
      return all
        .filter((p) => !p.died)
        .slice(0, 300)
        .map(link);
    if (which === "memory")
      return all
        .filter((p) => p.died)
        .sort((a, b) =>
          (b.died === "?" ? "" : b.died!).localeCompare(a.died === "?" ? "" : a.died!),
        )
        .map(link);
    return all
      .filter((p) => (which === "0" ? /^[0-9]/.test(p.slug) : p.slug.startsWith(which)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(link);
  });

/** Performer names for search autocomplete (from our own list of pornstars). */
export const suggestPerformers = createServerFn({ method: "GET" })
  .validator((q: string) => String(q).slice(0, 60))
  .handler(async ({ data: q }): Promise<string[]> => {
    const { performersMatching } = await import("./performers.server");
    return performersMatching(q);
  });
