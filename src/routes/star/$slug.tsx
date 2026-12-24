import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { FullTile, SeoPage, SeoTile, RuledHeading } from "@/components/twitpic/SeoPage";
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
import {
  getPerformer,
  getPortrait,
  isTheirs,
  longDate,
  shortDate,
  type Performer,
} from "@/lib/twitpic/performer";

type PerformerPage = StarPage & {
  performer: Performer | null;
  full: FullVideo[];
  /** Their picture, for a tribute (null: none found). */
  portrait: string | null;
};

/** Fewer of their full videos than this, and no X videos: the page stays out of search results. */
const PERFORMER_MIN_FULL = 4;

/**
 * How long a performer's page waits for their videos. The first search for a name has every
 * thumbnail checked, which can take a while; cut short, the page showed none (and stayed out of
 * search results). Once checked, the same search answers at once.
 */
const FULL_WAIT_MS = 25_000;

/** Their full-length videos, most watched first: searched by name, kept only where they are in it (title, or one of a few performers listed). */
async function fullOf(name: string): Promise<FullVideo[]> {
  const pages = await Promise.allSettled([
    fetchFullVideos(name, 1, "all", FULL_WAIT_MS),
    fetchFullVideos(name, 2, "all", FULL_WAIT_MS),
  ]);
  const seen = new Set<string>();
  return pages
    .flatMap((p) => (p.status === "fulfilled" ? p.value : []))
    .filter((v) => isTheirs(name, v) && !seen.has(v.id) && !!seen.add(v.id))
    .sort((a, b) => b.views - a.views);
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
    const [page, full, portrait] = await Promise.all([
      x
        ? fetchStar(x.slug).catch(() => {
            markUpstreamDown();
            return null;
          })
        : Promise.resolve(null),
      fullOf(name).catch(() => [] as FullVideo[]),
      performer?.died
        ? getPortrait({ data: params.slug }).catch(() => null)
        : Promise.resolve(null),
    ]);
    return {
      star: page?.star ?? { slug: params.slug, name, handle: null },
      videos: page?.videos ?? [],
      performer,
      full,
      portrait,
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
    ? `Remembering ${star.name}${born ? ` (${born} – ${died ?? "?"})` : died ? ` (died ${died})` : ""}. Their full-length videos, free to watch.`
    : `${star.name}'s full-length videos${star.handle ? ` and their own clips on X (@${star.handle})` : ""}, most watched first.`;
  return (
    <SeoPage
      heading={headingOf(data)}
      blurb={blurb}
      header={
        performer?.died ? (
          <Tribute
            name={star.name}
            heading={headingOf(data)}
            born={shortDate(performer.born)}
            died={shortDate(performer.died)}
            portrait={data.portrait}
            // Without a portrait, their most watched video's picture: there is always a face.
            fallback={full[0]?.thumb ?? videos[0]?.video.poster ?? null}
            fund={MEMORIAL_FUNDS[star.slug] ?? null}
          />
        ) : undefined
      }
      videos={videos}
      empty={
        full.length || again.isFetching
          ? ""
          : "Their videos couldn't be loaded just now. Try again in a minute."
      }
      after={
        <>
          <RuledHeading as="p" className="mt-6">
            <Link to="/stars" className="hover:text-foreground hover:underline">
              All performers
            </Link>
          </RuledHeading>
        </>
      }
    >
      {again.isFetching && !full.length && (
        <p className="mt-6 text-[14px] text-muted-foreground">Loading their videos…</p>
      )}
      {full.length > 0 && (
        <section className="mt-6">
          <RuledHeading>Full-length videos</RuledHeading>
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
      <RuledHeading>More from this account (18+)</RuledHeading>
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

/**
 * A tribute's header: their picture in a small circle, their name and dates beneath it, then the page's heading and a line remembering them.
 */
/**
 * The memorial fund for one who died, where the press has reported one (never a stranger's campaign):
 * the fundraiser's address, its title, and the outlet whose report links to it.
 */
type MemorialFund = {
  url: string;
  /** The button's words. */
  title: string;
  /** The outlet whose report links to it. */
  reportedBy: string;
  /** GoFundMe shows donations as paused or closed. */
  closed?: boolean;
};

/** Each one checked by hand: the campaign page itself, and a news report linking it. */
const MEMORIAL_FUNDS: Record<string, MemorialFund> = {
  // In Loving Memory of Chantal Danielle: her funeral and her daughter. TMZ, 2026-12-14.
  "chantal-danielle": {
    url: "https://www.gofundme.com/f/in-loving-memory-of-chantal-danielle",
    title: "Support her daughter",
    reportedBy: "TMZ",
    closed: true,
  },
  // Remembering Kylie: by her sister, to bring her home for burial. Parade, 2025.
  "kylie-page": {
    url: "https://www.gofundme.com/f/remembering-kylie-help-her-loved-ones",
    title: "Help her loved ones",
    reportedBy: "Parade",
  },
  // Sophia Leone's Memorial Fund, by her stepfather. The Daily Beast, 2024.
  "sophia-leone": {
    url: "https://www.gofundme.com/f/sophia-leones-memorial-fund",
    title: "Her memorial fund",
    reportedBy: "The Daily Beast",
    closed: true,
  },
  // Kagney's Memorial, by friends for her mother. The Daily Caller, 2024.
  "kagney-linn-karter": {
    url: "https://www.gofundme.com/f/kagneys-memorial",
    title: "Her memorial fund",
    reportedBy: "The Daily Caller",
    closed: true,
  },
  // By her family, to bring her home to Chicago for burial. International Business Times, 2022.
  "angelina-please": {
    url: "https://www.gofundme.com/f/help-bring-my-sister-home-for-burial",
    title: "Bring her home",
    reportedBy: "International Business Times",
    closed: true,
  },
};

function Tribute({
  name,
  heading,
  born,
  died,
  portrait,
  fallback,
  fund,
}: {
  name: string;
  heading: string;
  born: string | null;
  died: string | null;
  portrait: string | null;
  fallback: string | null;
  fund: MemorialFund | null;
}) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  return (
    <header className="-mx-4 -mt-6 flex flex-col items-center bg-[radial-gradient(120%_70%_at_50%_0%,#1c1c24_0%,transparent_70%)] px-4 pt-10 text-center">
      {/* Small: their only picture is 150 px square, sharp only this size. */}
      <div className="relative size-20 overflow-hidden rounded-full bg-surface shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_12px_40px_rgba(0,0,0,0.6)]">
        {portrait || fallback ? (
          <img
            src={(portrait || fallback)!}
            alt={name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="absolute inset-0 grid place-items-center font-serif text-[28px] text-muted-foreground"
          >
            {initials}
          </span>
        )}
      </div>
      <p className="mt-5 font-serif text-[26px] font-semibold tracking-wide">{name}</p>
      {(born || died) && (
        <p className="mt-1 text-[12px] text-muted-foreground">
          {born ? `${born} – ${died ?? "?"}` : `Died ${died}`}
        </p>
      )}
      <span aria-hidden className="mt-5 h-px w-12 bg-line" />
      {/* Each on one line: the heading's size follows its length, so any name fits the width. */}
      <div className="mt-5 w-full [container-type:inline-size]">
        <h1
          className="whitespace-nowrap font-semibold leading-snug tracking-[-0.005em]"
          style={{ fontSize: `min(22px, calc(100cqw / ${(heading.length * 0.57).toFixed(1)}))` }}
        >
          {heading}
        </h1>
        <h2 className="mt-1.5 text-[13px] font-normal leading-normal text-muted-foreground [text-wrap:balance] md:text-[15px]">
          Remembering {name}.<br />
          Their full-length videos, free to watch.
        </h2>
      </div>
      {fund && (
        <div className="mt-5 flex flex-col items-center gap-1.5">
          <a
            href={fund.url}
            target="_blank"
            rel="noopener nofollow"
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-surface px-4 text-[13px] font-semibold text-foreground shadow-[0_0_0_1px_#2A2A33] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-4 text-[#EC5D5E]"
              fill="currentColor"
            >
              <path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 19 5 21 8.6 19.6 11.8 17.5 16.4 12 21 12 21z" />
            </svg>
            {fund.title} · GoFundMe
          </a>
          <p className="text-[11px] text-muted-foreground">
            The memorial fund {fund.reportedBy} reported
          </p>
        </div>
      )}
    </header>
  );
}
