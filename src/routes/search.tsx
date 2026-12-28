import { inViewOrder } from "@/lib/twitpic/mix";
import { track } from "@/lib/twitpic/taste";
import { type Mixed } from "@/lib/twitpic/mix";
import { Spinner } from "@/components/twitpic/Spinner";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search as SearchIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/twitpic/AppShell";
import { PlayerDialog } from "@/components/twitpic/PlayerDialog";
import { StatusMessage } from "@/components/twitpic/StatusMessage";
import { VideoTile } from "@/components/twitpic/VideoTile";
import {
  fetchFull,
  fetchTopics,
  searchVideos,
  type FullOrder,
  type FullVideo,
} from "@/lib/twitpic/api";
import { FullTile } from "@/components/twitpic/SeoPage";
import { SuggestionList, useSuggestions } from "@/components/twitpic/Suggestions";
import { contentKey, readSettings, useSettings } from "@/lib/twitpic/settings";
import { SEARCH_SORTS, sortSearchResults, type SearchSort, type Video } from "@/lib/twitpic/types";

// Results are kept for this browser session, so going back or reloading is instant.
const CACHE = "twitpic.searches.v1";
/** Results are cached per query and content choice, so a safe search never shows 18+ results. */
const cacheKey = (q: string) => `${q.toLowerCase()}|${contentKey(readSettings())}`;
function readCache(q: string): Video[] | null {
  try {
    const all = JSON.parse(sessionStorage.getItem(CACHE) ?? "{}") as Record<string, Video[]>;
    return all[cacheKey(q)] ?? null;
  } catch {
    return null;
  }
}
function writeCache(q: string, videos: Video[]) {
  try {
    const all = JSON.parse(sessionStorage.getItem(CACHE) ?? "{}") as Record<string, Video[]>;
    all[cacheKey(q)] = videos;
    const keys = Object.keys(all);
    if (keys.length > 30) delete all[keys[0]!];
    sessionStorage.setItem(CACHE, JSON.stringify(all));
  } catch {
    /* storage full or blocked */
  }
}

export const Route = createFileRoute("/search")({
  // go=1 means the search was typed in the bottom bar just now.
  validateSearch: (s: Record<string, unknown>): { q?: string; go?: 1 } =>
    typeof s["q"] === "string" && s["q"]
      ? { q: s["q"].slice(0, 100), ...(String(s["go"]) === "1" ? { go: 1 as const } : {}) }
      : {},
  head: () => ({
    meta: [
      { title: "Search videos — Xtube" },
      { name: "description", content: "Find videos on X by topic." },
      { property: "og:title", content: "Search videos — Xtube" },
      { property: "og:description", content: "Find videos on X by topic." },
    ],
  }),
  component: SearchPage,
});

/** The full videos' order for each way of sorting the results. */
const FULL_ORDER: Record<SearchSort, FullOrder> = {
  relevant: "relevant",
  likes: "top-rated",
  views: "most-popular",
  newest: "latest",
};

type Result = Mixed<Video, FullVideo>;

/**
 * The results: every full video first; the posts from X after them, not mixed in, once the full
 * videos have no more pages to load (at once when there are none).
 */
const orderResults = (own: Video[], full: FullVideo[], fullDone: boolean): Result[] => [
  ...full.map((video): Result => ({ kind: "full", video })),
  ...(fullDone ? own.map((video, index): Result => ({ kind: "own", video, index })) : []),
];

function SearchPage() {
  const { q = "", go: typedNow } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const [text, setText] = useState(q);
  const [open, setOpen] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [sort, setSort] = useState<SearchSort>("relevant");
  const suggestions = useSuggestions(text, focused);
  const settings = useSettings();
  const { sensitive, adult } = settings;
  const content = { sensitive, adult };
  // What's trending on X right now; the server pulls it hourly, so this costs no search.
  const trends = useQuery({
    queryKey: ["topics"],
    queryFn: ({ signal }) => fetchTopics(signal),
    staleTime: 10 * 60_000,
  });
  const res = useQuery({
    queryKey: ["search", q.toLowerCase(), contentKey(content)],
    queryFn: async ({ signal }) => {
      const hit = readCache(q);
      if (hit) return hit;
      try {
        const r = await searchVideos(q, signal);
        writeCache(q, r.videos);
        return r.videos;
      } catch (e) {
        // X taking too long leaves just the full videos (not cached, so the next visit asks again).
        if (!signal.aborted && (e as Error)?.name === "TimeoutError") return [];
        throw e;
      }
    },
    enabled: q.trim().length > 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  // Full-length videos (Eporner, Pornhub) for the same words, by the viewer's 18+ and pairing:
  // a page from each source at a time, the next as the viewer nears the end.
  const fullRes = useInfiniteQuery({
    queryKey: ["search-full", q.toLowerCase(), FULL_ORDER[sort], contentKey(settings)],
    queryFn: ({ signal, pageParam }) =>
      fetchFull({ q, order: FULL_ORDER[sort], page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.more && last.videos.length ? last.page + 1 : undefined),
    enabled: q.trim().length > 0,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const fullVideos = (() => {
    const pages = (fullRes.data?.pages ?? []).map((pg) => pg.videos);
    // Most viewed is in order of views all the way down, across sources and pages.
    if (FULL_ORDER[sort] === "most-popular") return inViewOrder(pages, !!fullRes.hasNextPage);
    const seen = new Set<string>();
    return pages.flat().filter((v) => !seen.has(v.id) && !!seen.add(v.id));
  })();
  // A page that adds nothing to show yet on Most viewed: the next one is loaded.
  const shownAt = useRef({ pages: 0, shown: 0 });
  const loadedPages = fullRes.data?.pages.length ?? 0;
  useEffect(() => {
    const before = shownAt.current;
    shownAt.current = { pages: loadedPages, shown: fullVideos.length };
    if (
      FULL_ORDER[sort] === "most-popular" &&
      loadedPages > before.pages &&
      fullVideos.length === before.shown &&
      loadedPages < 40 &&
      fullRes.hasNextPage &&
      !fullRes.isFetchingNextPage
    )
      void fullRes.fetchNextPage();
  }, [loadedPages, fullVideos.length, sort, fullRes]);
  const fullTotal = fullRes.data?.pages[0]?.total ?? null;
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting) && fullRes.hasNextPage && !fullRes.isFetchingNextPage)
          void fullRes.fetchNextPage();
      },
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [fullRes, fullVideos.length]);
  const go = (value: string) => {
    const v = value.trim();
    if (!v) {
      void navigate({ search: {} });
      return;
    }
    track({ kind: "search", q: v });
    void navigate({ search: { q: v } });
  };
  useEffect(() => {
    if (!typedNow || !q) return;
    setText(q);
    go(q);
    void navigate({ search: { q }, replace: true });
    // Runs once per search typed in the bottom bar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedNow, q]);
  const videos = sortSearchResults(res.data ?? [], sort);
  const fullDone = !fullRes.isPending && !fullRes.hasNextPage && !fullRes.isFetching;
  const results = orderResults(videos, fullVideos, fullDone);
  // A new search starts over in relevance order.
  useEffect(() => setSort("relevant"), [q]);
  // A skeleton until the first results are in, for 8 seconds at most.
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    setWaitedOut(false);
    const t = setTimeout(() => setWaitedOut(true), 8000);
    return () => clearTimeout(t);
  }, [q, sort]);
  // A search fills at least three pages of full videos straight away (about 50), not one.
  const fullPages = fullRes.data?.pages.length ?? 0;
  useEffect(() => {
    if (fullPages > 0 && fullPages < 3 && fullRes.hasNextPage && !fullRes.isFetchingNextPage)
      void fullRes.fetchNextPage();
  }, [fullPages, fullRes]);
  // Nothing to show yet while full videos are still on their way: the skeleton stays.
  // "No results" only once both searches have finished and found nothing: never while one hasn't
  // started yet (the first moment of a page) or is still going.
  // Whatever comes first shows at once (the posts from X never hold up the full videos), and the
  // skeleton gives up after 8 seconds: every request also has its own time limit.
  const settled = !res.isPending && !res.isFetching && !fullRes.isPending && !fullRes.isFetching;
  const empty = !!q.trim() && results.length === 0 && (settled || waitedOut);
  const waiting = !!q.trim() && results.length === 0 && !empty;
  // Shown, but more full videos are still coming: skeleton tiles hold their places.
  const loadingMore = !waiting && !!q.trim() && fullRes.isFetching;

  return (
    <AppShell>
      <section className="mx-auto max-w-6xl px-4 pt-5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            go(text);
          }}
          className="relative hidden h-12 items-center gap-2 rounded-full bg-secondary px-4 focus-within:bg-background focus-within:ring-2 focus-within:ring-primary md:flex"
        >
          <SuggestionList
            items={suggestions}
            typed={text}
            onPick={(v) => {
              setText(v);
              (document.activeElement as HTMLElement | null)?.blur();
              go(v);
            }}
            onFill={(v) => setText(`${v} `)}
            className="absolute inset-x-0 top-full z-30 mt-2"
          />
          <SearchIcon className="size-5 text-muted-foreground" />
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFocused(true);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoComplete="off"
            placeholder="Search videos on X"
            aria-label="Search videos"
            enterKeyHint="search"
            maxLength={100}
            className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {text && (
            <button
              type="button"
              aria-label="Clear"
              className="grid size-11 place-items-center"
              onClick={() => {
                setText("");
                go("");
              }}
            >
              <X className="size-5 text-muted-foreground" />
            </button>
          )}
        </form>

        {!q ? (
          <div className="mt-6">
            {(trends.isPending || !!trends.data?.length) && (
              <h2 className="text-[17px] font-extrabold">Trending now</h2>
            )}
            <div className="mt-3 flex flex-wrap gap-2" aria-busy={trends.isPending}>
              {trends.isPending && <Spinner label="Loading trends" />}
              {(trends.data ?? []).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setText(s);
                    go(s);
                  }}
                  className="min-h-11 rounded-full border px-4 text-[15px] font-semibold hover:bg-secondary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : empty && res.isError ? (
          <StatusMessage title="Search didn't work">{res.error.message}</StatusMessage>
        ) : empty ? (
          <StatusMessage title={`No videos for “${q}”`}>
            Try a different word or a broader topic.
          </StatusMessage>
        ) : (
          <>
            <div className="mt-4 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-[24px] font-extrabold leading-tight">{q}</h1>
                <p className="text-[14px] text-muted-foreground">
                  {waiting
                    ? "Searching…"
                    : (fullTotal ?? 0) > fullVideos.length
                      ? `${(videos.length + (fullTotal ?? 0)).toLocaleString()}+ videos`
                      : loadingMore
                        ? `${results.length}+ videos`
                        : `${results.length} video${results.length === 1 ? "" : "s"}`}{" "}
                  · {SEARCH_SORTS.find((x) => x.id === sort)?.heading}
                </p>
              </div>
            </div>
            <div
              role="group"
              aria-label="Sort results"
              className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1"
            >
              {SEARCH_SORTS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={sort === x.id}
                  onClick={() => setSort(x.id)}
                  className={`h-9 shrink-0 rounded-full border px-4 text-[14px] font-semibold transition ${
                    sort === x.id
                      ? "border-foreground bg-foreground text-background"
                      : "hover:bg-secondary"
                  }`}
                >
                  {x.label}
                </button>
              ))}
            </div>
            {waiting ? (
              <div
                aria-busy="true"
                aria-label="Searching"
                className="mt-3 grid grid-cols-2 items-start gap-x-2 gap-y-4 sm:gap-x-4 sm:gap-y-6 md:grid-cols-3 lg:grid-cols-4"
              >
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} aria-hidden="true">
                    <div className="aspect-video animate-pulse rounded bg-surface" />
                    <div className="mt-2 h-3 w-11/12 animate-pulse rounded bg-surface" />
                    <div className="mt-1.5 h-2.5 w-1/3 animate-pulse rounded bg-surface" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 items-start gap-x-2 gap-y-4 sm:gap-x-4 sm:gap-y-6 md:grid-cols-3 lg:grid-cols-4">
                {results.map((r) =>
                  r.kind === "own" ? (
                    <VideoTile key={r.video.id} video={r.video} onOpen={() => setOpen(r.index)} />
                  ) : (
                    <FullTile key={`e:${r.video.id}`} video={r.video} />
                  ),
                )}
                {loadingMore &&
                  Array.from({ length: results.length % 2 ? 5 : 4 }, (_, i) => (
                    <div key={`sk${i}`} aria-hidden="true">
                      <div className="aspect-video animate-pulse rounded bg-surface" />
                      <div className="mt-2 h-3 w-11/12 animate-pulse rounded bg-surface" />
                      <div className="mt-1.5 h-2.5 w-1/3 animate-pulse rounded bg-surface" />
                    </div>
                  ))}
              </div>
            )}
            {loadingMore && <span className="sr-only">Loading more videos</span>}
            <div ref={moreRef} aria-hidden="true" className="h-px" />
          </>
        )}
      </section>
      <PlayerDialog videos={videos} index={open} onIndex={setOpen} />
    </AppShell>
  );
}
