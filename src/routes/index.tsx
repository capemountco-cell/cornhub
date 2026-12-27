import { type InfiniteData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { everyOther, inViewOrder, inWindow, withoutRepeats } from "@/lib/twitpic/mix";
import { Spinner } from "@/components/twitpic/Spinner";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/twitpic/AppShell";
import { SlidersIcon } from "@/components/twitpic/icons";
import { Segmented } from "@/components/twitpic/Segmented";
import { PlayerDialog } from "@/components/twitpic/PlayerDialog";
import { StatusMessage, pillButton } from "@/components/twitpic/StatusMessage";
import { VideoTile } from "@/components/twitpic/VideoTile";
import { fetchFeed, fetchFull, fetchFullTop, type FullOrder } from "@/lib/twitpic/api";
import { readSnapshot, saveSnapshot } from "@/lib/twitpic/snapshot";
import { SortMenu } from "@/components/twitpic/SortMenu";
import { contentKey, updateSettings, useSettings } from "@/lib/twitpic/settings";
import { PortraitGifs } from "@/components/twitpic/Gifs";
import { RANGE_OPTIONS, isTall, type FeedPage, type Range, type Sort } from "@/lib/twitpic/types";
import { Explore, FullTile } from "@/components/twitpic/SeoPage";
import { canonical, jsonLd, webSite } from "@/lib/twitpic/seo";
import { parseRange, parseSort } from "../../backend/twitpic-api/parse.ts";

/** One full-length video (from Eporner or Pornhub) is placed after every this many of the ranking's. */

/**
 * A title made of words, not an upload's file code ("FC22371112", "Pml 26 12 10 …"): New shows the
 * newest uploads, and raw ones often carry only a code.
 */
/** Watched this often, a new upload shows on New whatever its title. */
const POPULAR_VIEWS = 1000;
/** Full videos the feed loads before anything else: a few screens' worth. */
const FULL_SCREEN = 24;

function readableTitle(t: string): boolean {
  return (t.match(/\b[A-Za-z][a-z]{2,}\b/g)?.length ?? 0) >= 3;
}

/** A saved ranking older than this is not shown while the live one loads. */
const SNAPSHOT_MAX_AGE = 3 * 86_400_000;

const RANGE_TITLES: Record<Range, string> = {
  live: "Newest",
  "24h": "Top today",
  "3d": "Top, last 3 days",
  "7d": "Top this week",
};

/** How far back each time range looks. */
const RANGE_HOURS: Record<Range, number> = { live: 24 * 7, "24h": 24, "3d": 72, "7d": 24 * 7 };

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { range?: Range; sort?: Sort } => ({
    ...(s["range"] ? { range: parseRange(String(s["range"])) } : {}),
    ...(s["sort"] ? { sort: parseSort(String(s["sort"])) } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Xtube — free full-length porn videos, pornstars, GIFs & photos" },
      {
        name: "description",
        content:
          "Xtube (X Tube): free full-length porn videos in 80 categories, thousands of pornstars, GIFs and photos, plus top X creators. Ranked live, no sign-up. 18+ only.",
      },
      {
        property: "og:title",
        content: "Xtube — free full-length porn videos, pornstars, GIFs & photos",
      },
      {
        property: "og:description",
        content:
          "Xtube (X Tube): free full-length porn videos in 80 categories, thousands of pornstars, GIFs and photos, plus top X creators. Ranked live, no sign-up. 18+ only.",
      },
    ],
    // ?range= and ?sort= views are the same page to search engines.
    links: [canonical("/")],
    // Tells Google the site's name ("Xtube"); without it Google shows the registrar, it.com Domains.
    scripts: [jsonLd(webSite())],
  }),
  component: Ranking,
});

function Ranking() {
  const search = Route.useSearch();
  const range = search.range ?? "live";
  const sort = search.sort ?? "trending";
  const navigate = useNavigate({ from: "/" });
  const [open, setOpen] = useState<number | null>(null);

  const { tallOnly, sensitive, adult, people, memes, violence, ads, pairing } = useSettings();
  const content = { sensitive, adult, people, memes, violence, ads, pairing };
  // The ranking this browser last saw, drawn at once while the live one loads. Read after the
  // first render, so the server's HTML and the browser's first render still match.
  const snapKey = `feed:${range}:${sort}:${contentKey(content)}`;
  const [snap, setSnap] = useState<{ key: string; page: FeedPage } | null>(null);
  useEffect(() => {
    const s = readSnapshot<FeedPage>(snapKey, SNAPSHOT_MAX_AGE);
    setSnap(s ? { key: snapKey, page: s.value } : null);
  }, [snapKey]);
  const q = useInfiniteQuery({
    queryKey: ["feed", range, sort, contentKey(content)],
    queryFn: ({ pageParam, signal }) =>
      fetchFeed({ range, sort, offset: pageParam, limit: 30, content }, signal),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    placeholderData: (): InfiniteData<FeedPage, number> | undefined =>
      snap?.key === snapKey ? { pages: [snap.page], pageParams: [0] } : undefined,
    // Rankings change daily or when someone pays to refresh; polling only reads the cache.
    refetchInterval: 120_000,
    staleTime: 30_000,
  });
  const firstPage = q.isPlaceholderData ? undefined : q.data?.pages[0];
  useEffect(() => {
    if (firstPage?.videos.length) saveSnapshot(snapKey, firstPage);
  }, [firstPage, snapKey]);

  // Past the ranking, pages go on through every stored video, so one can appear twice: keep the first.
  const all = useMemo(() => {
    const ids = new Set<string>();
    return (q.data?.pages.flatMap((p) => p.videos) ?? []).filter(
      (v) => !ids.has(v.id) && !!ids.add(v.id),
    );
  }, [q.data]);
  // "Portrait Only": just the vertical ones.
  const videos = useMemo(() => (tallOnly ? all.filter((v) => isTall(v)) : all), [all, tallOnly]);
  const first = q.data?.pages[0];
  // Full-length videos (Eporner, Pornhub) follow the sort: Most liked their best rated, Most viewed
  // their most watched; Trending on New (the default) their newest uploads, two before each video
  // from X, refreshed every few minutes, and on 24h/3d/7d the week's most watched.
  // Most liked or Most viewed on 24h/3d/7d: the week's top, those added in that window, best first.
  const ranked = range !== "live" && (sort === "likes" || sort === "views");
  const fullOrder: FullOrder = ranked
    ? "top-weekly"
    : sort === "likes"
      ? "top-rated"
      : sort === "views"
        ? "most-popular"
        : range === "live" || sort === "latest"
          ? "latest"
          : "top-weekly";
  const full = useInfiniteQuery({
    queryKey: ["full-home", fullOrder, contentKey(content)],
    queryFn: ({ signal, pageParam }) =>
      fetchFull({ q: "", order: fullOrder, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.more && last.videos.length ? last.page + 1 : undefined),
    staleTime: fullOrder === "latest" ? 2 * 60_000 : 5 * 60_000,
    refetchInterval: fullOrder === "latest" ? 5 * 60_000 : false,
    refetchOnWindowFocus: fullOrder === "latest",
    retry: 1,
  });
  // On 24h/3d/7d, what Xtube's own viewers watched most in that window comes first; the sources'
  // weekly top fills the rest.
  const withOwnTop = range !== "live" && sort === "trending";
  const ownTop = useQuery({
    queryKey: ["full-top", range, contentKey(content)],
    queryFn: ({ signal }) => fetchFullTop(range as "24h" | "3d" | "7d", signal),
    enabled: withOwnTop,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const fullVideos = useMemo(() => {
    const seen = new Set<string>();
    const own = withOwnTop ? (ownTop.data ?? []) : [];
    const pages = (full.data?.pages ?? []).map((pg) => pg.videos);
    // Most viewed is in order of views all the way down, across sources and pages.
    const sources = ranked
      ? inWindow(pages.flat(), RANGE_HOURS[range], sort === "likes" ? "rating" : "views")
      : fullOrder === "most-popular"
        ? inViewOrder(pages, !!full.hasNextPage)
        : pages.flat();
    // One copy of a video uploaded twice (to two sites, or twice to one).
    return withoutRepeats(
      [...own, ...sources].filter(
        (v) =>
          (fullOrder !== "latest" || readableTitle(v.title) || v.views >= POPULAR_VIEWS) &&
          !seen.has(v.id) &&
          !!seen.add(v.id),
      ),
    );
  }, [full.data, full.hasNextPage, fullOrder, ownTop.data, withOwnTop, ranked, range, sort]);
  // A screenful of full videos before anything else.
  useEffect(() => {
    if (fullVideos.length < FULL_SCREEN && full.hasNextPage && !full.isFetchingNextPage)
      void full.fetchNextPage();
  }, [fullVideos.length, full]);
  // On Most viewed a page can add nothing to show yet (its videos wait for the other sources to
  // reach them): the next one is loaded then, as scrolling to the end would find nothing new.
  const shownAt = useRef({ pages: 0, shown: 0 });
  const fullPages = full.data?.pages.length ?? 0;
  useEffect(() => {
    const before = shownAt.current;
    shownAt.current = { pages: fullPages, shown: fullVideos.length };
    if (
      fullOrder === "most-popular" &&
      fullPages > before.pages &&
      fullVideos.length === before.shown &&
      fullPages < 40 &&
      full.hasNextPage &&
      !full.isFetchingNextPage
    )
      void full.fetchNextPage();
  }, [fullPages, fullVideos.length, fullOrder, full]);
  // Videos from X change far more slowly than the sources' uploads: shown, every visit would open
  // on the same ones for days. They only fill in when the full videos run short (a source down,
  // or the end of its list); /clips has them all.
  const xFills =
    full.isError ||
    (!full.isPending && !full.hasNextPage) ||
    (full.isSuccess && fullVideos.length < FULL_SCREEN && !full.isFetching);
  const tiles = useMemo(
    () => everyOther(xFills ? videos : [], fullVideos, Number.MAX_SAFE_INTEGER),
    [xFills, videos, fullVideos],
  );
  const noFull = fullVideos.length === 0;

  return (
    <AppShell
      overlay
      headerLeft={
        <>
          <Link
            to="/settings"
            aria-label="Settings"
            className="grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors max-md:drop-shadow md:border md:border-line md:bg-surface md:text-foreground md:hover:bg-secondary"
          >
            <SlidersIcon className="size-5" />
          </Link>
        </>
      }
    >
      <section className="relative mx-auto max-w-6xl max-md:px-0 md:px-4 md:pt-4">
        {/* Not shown, but still the page's heading for search engines and screen readers. */}
        <h1 className="sr-only">{RANGE_TITLES[range]}</h1>
        {/* Phones: floats over the first row under the header, and scrolls away with the page. */}
        <div className="flex items-center justify-between gap-2 max-md:absolute max-md:inset-x-0 max-md:top-[calc(env(safe-area-inset-top)+4rem)] max-md:z-20 max-md:px-3 [&>*]:max-md:rounded-xl [&>*]:max-md:bg-black/45 [&>*]:max-md:text-white [&>*]:max-md:backdrop-blur-md">
          <Segmented
            label="Time range"
            options={RANGE_OPTIONS}
            value={range}
            onChange={(r) => {
              const { range: _old, ...rest } = search;
              void navigate({ search: r === "live" ? rest : { ...rest, range: r } });
            }}
            compact
          />
          <div className="shrink-0">
            <SortMenu
              sort={sort}
              tallOnly={tallOnly}
              onSort={(v) => navigate({ search: (s) => ({ ...s, sort: v }) })}
              onTallOnly={(on) => updateSettings({ tallOnly: on })}
            />
          </div>
        </div>

        {tallOnly ? (
          // Portrait Only: upright GIFs from RedGIFs, sorted as the page is.
          <PortraitGifs
            pairing={pairing}
            order={
              range !== "live" && sort !== "latest"
                ? "top7"
                : sort === "views" || sort === "likes"
                  ? "top"
                  : sort === "latest"
                    ? "latest"
                    : "trending"
            }
          />
        ) : noFull && (q.isPending || full.isPending) ? (
          <div className="grid min-h-[60vh] place-items-center">
            <Spinner size={40} label="Loading videos" />
          </div>
        ) : noFull && q.isError ? (
          <StatusMessage
            title="Couldn't load the ranking"
            action={
              <button type="button" className={pillButton} onClick={() => q.refetch()}>
                Try again
              </button>
            }
          >
            {q.error.message}
          </StatusMessage>
        ) : noFull && videos.length === 0 && all.length > 0 ? (
          <StatusMessage
            title="No tall videos here yet"
            action={
              <button
                type="button"
                className={pillButton}
                onClick={() => updateSettings({ tallOnly: false })}
              >
                Show all videos
              </button>
            }
          >
            None of the videos loaded so far are vertical. Try another time range, or turn off Tall
            videos only.
          </StatusMessage>
        ) : noFull && videos.length === 0 ? (
          <StatusMessage
            title={first?.error ? "The live source is offline" : "No videos yet"}
            action={
              <button type="button" className={pillButton} onClick={() => q.refetch()}>
                Check again
              </button>
            }
          >
            {first?.error
              ? "Xtube couldn't reach X just now. The ranking fills in automatically as soon as it's back."
              : "Nothing has crossed the like threshold in this window yet. Try a longer range."}
          </StatusMessage>
        ) : (
          <>
            {/* Widescreen tiles: the sources' thumbnails are 16:9 (640x360 at most); cropped tall,
                a third of one was blown up to fill the tile and looked blurry. */}
            <ol className="grid grid-cols-2 items-start gap-x-2 gap-y-4 max-md:px-2 max-md:pt-[calc(env(safe-area-inset-top)+7.5rem)] sm:gap-x-4 sm:gap-y-6 md:mt-4 md:grid-cols-3 lg:grid-cols-4">
              {tiles.map((t) =>
                t.kind === "own" ? (
                  <li key={t.video.id}>
                    <VideoTile
                      video={t.video}
                      rank={sort === "latest" ? undefined : t.index + 1}
                      onOpen={() => setOpen(t.index)}
                    />
                  </li>
                ) : (
                  <li key={`e:${t.video.id}`}>
                    <FullTile video={t.video} />
                  </li>
                ),
              )}
            </ol>
            {full.hasNextPage ? (
              <LoadMore
                busy={full.isFetchingNextPage}
                failed={full.isFetchNextPageError}
                onMore={() => void full.fetchNextPage()}
              />
            ) : (
              // The full videos ran out: X's fill in.
              xFills &&
              q.hasNextPage &&
              !q.isPlaceholderData && (
                <LoadMore
                  busy={q.isFetchingNextPage}
                  failed={q.isFetchNextPageError}
                  onMore={() => void q.fetchNextPage()}
                />
              )
            )}
          </>
        )}
        {/* Plain words about the site, for people (and search engines) asking what Xtube is. */}
        <p className="mx-auto max-w-2xl px-4 pb-28 pt-10 text-center text-[13px] leading-5 text-muted-foreground">
          Xtube (X Tube) is back as a new site: free full-length porn videos in{" "}
          <Link to="/categories" className="underline">
            80 categories
          </Link>
          , and{" "}
          <Link to="/clips" className="underline">
            X clips
          </Link>{" "}
          from the hottest adult creators, ranked live. No sign-up. 18+ only.
        </p>
      </section>
      <PlayerDialog videos={videos} index={open} onIndex={setOpen} />
      <div className="mx-auto max-w-6xl px-4 pb-32">
        <Explore />
      </div>
    </AppShell>
  );
}

/** Loads the next page as the viewer nears the bottom; a button only if loading failed. */
function LoadMore({
  busy,
  failed,
  onMore,
}: {
  busy: boolean;
  failed: boolean;
  onMore: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  useEffect(() => {
    more.current = onMore;
  }, [onMore]);
  useEffect(() => {
    const el = ref.current;
    if (!el || busy || failed) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && more.current(), {
      rootMargin: "1200px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [busy, failed]);
  return (
    <div ref={ref} className="flex min-h-24 items-center justify-center py-8">
      {failed ? (
        <button type="button" className={pillButton} onClick={onMore}>
          Try again
        </button>
      ) : (
        <Spinner label="Loading more videos" />
      )}
    </div>
  );
}
