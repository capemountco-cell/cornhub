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
