import { createFileRoute } from "@tanstack/react-router";
import { ADULT_SITE } from "@/lib/twitpic/config";
import { allPerformersWithNews } from "@/lib/twitpic/performers.server";
import {
  CATEGORIES,
  SITE,
  TRENDING,
  fetchSitemapData,
  isRemovedHandle,
  type SitemapData,
  watchParam,
} from "@/lib/twitpic/seo";

/**
 * /sitemap.xml: every page worth a search result. The rankings and topics first, then creators,
 * then the indexable videos (most liked first). Built from the API, hourly at most.
 */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        let data: SitemapData = { videos: [], creators: [], topics: [] };
        try {
          data = await fetchSitemapData();
        } catch {
          // The fixed pages are still listed.
        }
        const now = new Date().toISOString();
        // Each full video's thumbnail, listed with its watch page so Google Images can find it.
        const images = new Map(
          (data.fullImages ?? [])
            .filter((i) => i.thumb.startsWith("https://"))
            .map((i) => [i.id, i]),
        );
        const urls: string[] = [
          entry("/", now, "hourly", "1.0"),
          ...Object.keys(TRENDING).map((p) => entry(`/trending/${p}`, now, "hourly", "0.9")),
          entry("/clips", now, "daily", "0.9"),
          entry("/trends", now, "hourly", "0.9"),
          entry("/articles", now, "weekly", "0.8"),
          ...(data.weeks ?? []).map((w) => entry(`/articles/${w}`, undefined, "weekly", "0.7")),
          ...(data.trends ?? []).map((t) => entry(`/trends/${t}`, undefined, "daily", "0.7")),
          ...data.topics.map((t) => entry(`/topic/${t}`, now, "daily", "0.8")),
          ...(ADULT_SITE
            ? [
                entry("/categories", now, "weekly", "0.8"),
                ...CATEGORIES.map((c) => entry(`/category/${c.slug}`, now, "daily", "0.8")),
                entry("/gifs", now, "daily", "0.8"),
                ...CATEGORIES.map((c) => entry(`/gifs/${c.slug}`, now, "daily", "0.7")),
                entry("/photos", now, "daily", "0.8"),
                ...CATEGORIES.map((c) => entry(`/photos/${c.slug}`, now, "daily", "0.7")),
              ]
            : []),
          ...(ADULT_SITE || (data.stars ?? []).length
            ? [entry("/stars", now, "daily", "0.8")]
            : []),
          ...(ADULT_SITE
            ? ["0", ..."abcdefghijklmnopqrstuvwxyz"].map((l) =>
                entry(`/stars/${l}`, undefined, "weekly", "0.6"),
              )
            : []),
          ...(data.stars ?? []).map((t) => entry(`/star/${t}`, undefined, "daily", "0.7")),
          // Every performer with a page: Pornhub's pornstars with 25+ videos, and those who died.
          ...(ADULT_SITE
            ? (await allPerformersWithNews())
                .filter((p) => !(data.stars ?? []).includes(p.slug))
                .map((p) => entry(`/star/${p.slug}`, undefined, "weekly", p.died ? "0.7" : "0.6"))
            : []),
          ...data.creators
            .filter((h) => !isRemovedHandle(h))
            .map((h) => entry(`/creator/${h}`, undefined, "weekly", "0.5")),
          ...data.videos.map((v) => entry(`/v/${v.id}`, v.at, undefined, "0.6")),
          ...(data.full ?? []).map((id) => fullEntry(id, images.get(id))),
        ];
        const xml =
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n' +
          urls.join("\n") +
          "\n</urlset>\n";
        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});

function entry(
  path: string,
  lastmod?: string,
  changefreq?: string,
  priority?: string,
  image?: string,
): string {
  return (
    `<url><loc>${escapeXml(SITE + path)}</loc>` +
    (lastmod ? `<lastmod>${lastmod}</lastmod>` : "") +
    (changefreq ? `<changefreq>${changefreq}</changefreq>` : "") +
    (priority ? `<priority>${priority}</priority>` : "") +
    (image ? `<image:image><image:loc>${escapeXml(image)}</image:loc></image:image>` : "") +
    "</url>"
  );
}

/** The player a full video plays in on its watch page (its source's embed). */
function playerOf(id: string): string | null {
  if (id.startsWith("ph-")) return `https://www.pornhub.com/embed/${id.slice(3)}`;
  return /^[A-Za-z0-9]{6,20}$/.test(id) ? `https://www.eporner.com/embed/${id}/` : null;
}

/**
 * A full video's watch page with Google's video entry (thumbnail, title, player, adult), so it
 * can show in the Videos tab; a page whose picture isn't known is listed plainly.
 */
function fullEntry(id: string, v?: { thumb: string; title: string }): string {
  const player = playerOf(id);
  if (!v || !player) return entry(`/e/${id}`, undefined, "weekly", "0.5");
  const title = escapeXml(v.title.slice(0, 100) || "Full-length video");
  return (
    `<url><loc>${escapeXml(`${SITE}/e/${watchParam({ id, title: v.title })}`)}</loc><changefreq>weekly</changefreq><priority>0.5</priority>` +
    `<image:image><image:loc>${escapeXml(v.thumb)}</image:loc></image:image>` +
    `<video:video><video:thumbnail_loc>${escapeXml(v.thumb)}</video:thumbnail_loc>` +
    `<video:title>${title}</video:title><video:description>${title}. Free full-length video on Xtube.</video:description>` +
    `<video:player_loc>${escapeXml(player)}</video:player_loc>` +
    `<video:family_friendly>no</video:family_friendly></video:video></url>`
  );
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === "&" ? "&amp;" : c === "'" ? "&apos;" : "&quot;",
  );
}
