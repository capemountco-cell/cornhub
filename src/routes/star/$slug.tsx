import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { FullTile, SeoPage, SeoTile } from "@/components/twitpic/SeoPage";
import {
  STAR_MIN_VIDEOS,
  canonical,
  fetchFullVideos,
  fetchStar,
  fullItemList,
  itemList,
  jsonLd,
  starBySlug,
  type FullVideo,
  type StarPage,
} from "@/lib/twitpic/seo";
import { canWatch, useSettings } from "@/lib/twitpic/settings";
import { getPerformer, isTheirs, longDate, type Performer } from "@/lib/twitpic/performer";

type PerformerPage = StarPage & { performer: Performer | null; full: FullVideo[] };

/** Fewer of their full videos than this, and no X videos: the page stays out of search results. */
const PERFORMER_MIN_FULL = 4;

/**
 * How long a performer's page waits for their videos. The first search for a name has every
 * thumbnail checked, which can take a while; cut short, the page showed none (and stayed out of
 * search results). Once checked, the same search answers at once.
 */
const FULL_WAIT_MS = 25_000;

/** Their full-length videos: searched by name, kept only where the name is theirs (title, tags). */
async function fullOf(name: string): Promise<FullVideo[]> {
  const pages = await Promise.allSettled([
    fetchFullVideos(name, 1, "all", FULL_WAIT_MS),
    fetchFullVideos(name, 2, "all", FULL_WAIT_MS),
  ]);
  const seen = new Set<string>();
  return pages
    .flatMap((p) => (p.status === "fulfilled" ? p.value : []))
    .filter((v) => isTheirs(name, v) && !seen.has(v.id) && !!seen.add(v.id));
}

function headingOf(p: PerformerPage): string {
  return p.performer?.died
    ? `In memory of ${p.star.name}: porn videos`
    : `${p.star.name} porn videos`;
}

/**
 * /star/<slug>: a performer's page. Their full-length videos (searched by name, only those that
 * name them), their own X account's videos when it is known, and, for one who has died, the dates
 * Wikidata records. Covers Pornhub's list of pornstars and Wikidata's adult performers who died.
 */
export const Route = createFileRoute("/star/$slug")({
  loader: async ({ params }): Promise<PerformerPage> => {
    const x = starBySlug(params.slug);
    const performer = await getPerformer({ data: params.slug }).catch(() => null);
    if (!x && !performer) throw notFound();
    const name = performer?.name ?? x!.name;
    const [page, full] = await Promise.all([
      x
        ? fetchStar(x.slug).catch(() => {
            markUpstreamDown();
            return null;
          })
        : Promise.resolve(null),
      fullOf(name).catch(() => [] as FullVideo[]),
    ]);
    return {
      star: page?.star ?? { slug: params.slug, name, handle: null },
      videos: page?.videos ?? [],
      performer,
      full,
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { star, videos, full, performer } = loaderData;
    const path = `/star/${star.slug}`;
    const heading = headingOf(loaderData);
    const died = longDate(performer?.died ?? null);
    const description = performer?.died
      ? `Remembering ${star.name}${died ? `, who died ${died}` : ""}: their full-length videos, free on Xtube.`
      : `${star.name} porn videos: ${full.length ? `${full.length}+ ` : ""}full-length scenes${
          star.handle ? ` and clips from @${star.handle} on X` : ""
        }, free on Xtube. No sign-up.`;
    const thin =
      full.length < PERFORMER_MIN_FULL && (!star.handle || videos.length < STAR_MIN_VIDEOS);
    const image = full[0]?.thumb || videos[0]?.video.poster;
    return {
      meta: [
        { title: `${heading} — Xtube` },
        { name: "description", content: description },
        { property: "og:title", content: `${heading} — Xtube` },
        { property: "og:description", content: description },
        ...(thin ? [{ name: "robots", content: "noindex, follow" }] : []),
        ...(image ? [{ property: "og:image", content: image }] : []),
      ],
      links: [canonical(path)],
      scripts: [
        full.length
          ? jsonLd(fullItemList(heading, path, full.slice(0, 30)))
          : jsonLd(itemList(heading, path, videos)),
      ],
    };
  },
  component: StarRoute,
});

function StarRoute() {
  const data = Route.useLoaderData();
  const { star, videos, performer } = data;
  // None came in time on the server: the browser asks again (the search is checked by then).
  const again = useQuery({
    queryKey: ["star-full", star.slug],
    queryFn: () => fullOf(star.name),
    enabled: data.full.length === 0,
    staleTime: 10 * 60_000,
  });
  const full = data.full.length ? data.full : (again.data ?? []);
  const born = longDate(performer?.born ?? null);
  const died = longDate(performer?.died ?? null);
  const blurb = performer?.died
    ? `Remembering ${star.name}${born || died ? ` (${born ?? "?"} – ${died ?? "?"})` : ""}. Their full-length videos, free to watch.`
    : `${star.name}'s full-length videos${star.handle ? ` and their own clips on X (@${star.handle})` : ""}, most watched first.`;
  return (
    <SeoPage
      heading={headingOf(data)}
      blurb={blurb}
      videos={videos}
      empty={
        full.length || again.isFetching
          ? ""
          : "Their videos couldn't be loaded just now. Try again in a minute."
      }
      after={
        <>
          {performer?.wiki && (
            <p className="mt-8 text-[14px] text-muted-foreground">
              About {star.name}:{" "}
              <a
                href={`https://en.wikipedia.org/wiki/${encodeURIComponent(performer.wiki)}`}
                target="_blank"
                rel="noopener nofollow"
                className="underline"
              >
                Wikipedia
              </a>
            </p>
          )}
          <p className="mt-4 text-[14px]">
            <Link to="/stars" className="font-semibold text-primary hover:underline">
              All performers
            </Link>
          </p>
        </>
      }
    >
      {again.isFetching && !full.length && (
        <p className="mt-6 text-[14px] text-muted-foreground">Loading their videos…</p>
      )}
      {full.length > 0 && (
        <section className="mt-6">
          <h2 className="text-[17px] font-bold">Full-length videos</h2>
          <ol className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {full.map((v) => (
              <li key={v.id}>
                <FullTile video={v} />
              </li>
            ))}
          </ol>
        </section>
      )}
      {star.handle && (
        <p className="mt-6 text-[14px]">
          <a
            href={`https://x.com/${star.handle}`}
            target="_blank"
            rel="noopener nofollow"
            className="font-semibold text-primary hover:underline"
          >
            Follow @{star.handle} on X
          </a>
        </p>
      )}
      {star.handle && <MoreBySettings slug={star.slug} shown={videos.map((v) => v.id)} />}
    </SeoPage>
  );
}

/** The account's other videos (18+ ones) for viewers who turned 18+ on; nothing otherwise. */
function MoreBySettings({ slug, shown }: { slug: string; shown: string[] }) {
  const settings = useSettings();
  const on = settings.adult !== "hide";
  const q = useQuery({
    queryKey: ["star-all", slug],
    queryFn: () => fetchStar(slug, true),
    enabled: on,
    staleTime: 5 * 60_000,
  });
  if (!on || !q.data) return null;
  const skip = new Set(shown);
  const more = q.data.videos.filter((v) => !skip.has(v.id) && canWatch(v, settings));
  if (!more.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-[17px] font-bold">More from this account (18+)</h2>
      <ol className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {more.map((v, i) => (
          <li key={v.id}>
            <SeoTile video={v} rank={i + 1} />
          </li>
        ))}
      </ol>
    </section>
  );
}
