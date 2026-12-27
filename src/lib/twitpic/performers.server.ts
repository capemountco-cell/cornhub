import rows from "./performers.json";

/**
 * Performers with a page of their own: Pornhub's list of pornstars (those with 25+ videos there),
 * plus every adult performer Wikidata records as having died, with the dates it gives. Built from
 * those public lists; read on the server only (it is large).
 */
export type Performer = {
  slug: string;
  name: string;
  /** Videos Pornhub lists for them (0 when known only from Wikidata). */
  videos: number;
  born: string | null;
  /** YYYY-MM-DD, "?" when Wikidata records a death without its date, null when living. */
  died: string | null;
  /** Their English Wikipedia article's title, when there is one. */
  wiki: string | null;
};

type Row = [string, string, number, string, string, string];
let bySlug: Map<string, Performer> | null = null;

function index(): Map<string, Performer> {
  bySlug ??= new Map(
    (rows as Row[]).map(([slug, name, videos, born, died, wiki]) => [
      slug,
      { slug, name, videos, born: born || null, died: died || null, wiki: wiki || null },
    ]),
  );
  return bySlug;
}

export function performerBySlug(slug: string): Performer | null {
  return index().get(slug) ?? null;
}

/** Everyone, most videos first (the sitemap's order). */
export function allPerformers(): Performer[] {
  return [...index().values()].sort((a, b) => b.videos - a.videos);
}

/** A performer two or more outlets reported dead (the backend reads Google News every six hours). */
type NewsDeath = { slug: string; name: string; at: string; f: number; m: number; gay: boolean };
let news: { at: number; list: NewsDeath[] } | null = null;

async function newsDeaths(): Promise<NewsDeath[]> {
  if (news && Date.now() - news.at < 10 * 60_000) return news.list;
  const { API_BASE } = await import("./config");
  try {
    const r = await fetch(`${API_BASE}?action=deaths`, { signal: AbortSignal.timeout(4000) });
    const list = r.ok ? (((await r.json()) as { deaths?: NewsDeath[] }).deaths ?? []) : [];
    news = { at: Date.now(), list };
  } catch {
    news = { at: Date.now() - 9 * 60_000, list: news?.list ?? [] };
  }
  return news.list;
}

/**
 * A reported death the site honours with a memorial: a woman, or someone Pornhub's (straight)
 * list has videos of; never one the reports call gay. The month it was reported stands for the
 * death's date until Wikidata has the day.
 */
function honour(d: NewsDeath, listed: Performer | null): Performer | null {
  if (listed?.died) return listed;
  if (d.gay) return null;
  const died = d.at.slice(0, 7);
  if (listed) return listed.videos > 0 || d.f > d.m ? { ...listed, died } : null;
  return d.f > d.m ? { slug: d.slug, name: d.name, videos: 0, born: null, died, wiki: null } : null;
}

/** One performer, with a death the news has reported since the list was built. */
export async function performerWithNews(slug: string): Promise<Performer | null> {
  const listed = performerBySlug(slug);
  if (listed?.died) return listed;
  const d = (await newsDeaths()).find((x) => x.slug === slug);
  return d ? honour(d, listed) : listed;
}

/** Everyone, as allPerformers, with the deaths reported in the news since. */
export async function allPerformersWithNews(): Promise<Performer[]> {
  const all = allPerformers();
  const reported = await newsDeaths();
  if (!reported.length) return all;
  const by = new Map(all.map((p) => [p.slug, p]));
  for (const d of reported) {
    const p = honour(d, by.get(d.slug) ?? null);
    if (p) by.set(p.slug, p);
  }
  return [...by.values()].sort((a, b) => b.videos - a.videos);
}

/**
 * Performers whose name starts with what's typed (or has a word that does), for search
 * autocomplete: a match from the start of the name first, then by how many videos they have.
 * Pairs listed as one ("X And Y") are left out.
 */
export function performersMatching(q: string, limit = 4): string[] {
  const t = q.toLowerCase().replace(/\s+/g, " ").trim();
  if (t.length < 2) return [];
  const hits: { name: string; videos: number; start: boolean }[] = [];
  for (const p of allPerformers()) {
    const n = p.name.toLowerCase();
    if (/ and /.test(n)) continue;
    const start = n.startsWith(t);
    if (start || n.includes(` ${t}`)) hits.push({ name: p.name, videos: p.videos, start });
  }
  return hits
    .sort((a, b) => Number(b.start) - Number(a.start) || b.videos - a.videos)
    .slice(0, limit)
    .map((h) => h.name);
}
