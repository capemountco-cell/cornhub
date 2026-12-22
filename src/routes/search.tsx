import { track } from "@/lib/twitpic/taste";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search as SearchIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/twitpic/AppShell";
import { PlayerDialog } from "@/components/twitpic/PlayerDialog";
import { StatusMessage } from "@/components/twitpic/StatusMessage";
import { TileSkeleton, VideoTile } from "@/components/twitpic/VideoTile";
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
      { title: "Search videos — Cornhub" },
      { name: "description", content: "Find videos on X by topic." },
      { property: "og:title", content: "Search videos — Cornhub" },
      { property: "og:description", content: "Find videos on X by topic." },
    ],
  }),
  component: SearchPage,
});

/** The full videos' order for each way of sorting the results. */
const FULL_ORDER: Record<SearchSort, FullOrder> = {
  relevant: "most-popular",
  likes: "top-rated",
  views: "most-popular",
  newest: "latest",
};

/** One full-length video after every this many search results from X. */
const SEARCH_FULL_EVERY = 3;

type Result = { kind: "own"; video: Video; index: number } | { kind: "full"; video: FullVideo };

/** The results from X with a full video after every SEARCH_FULL_EVERY; the rest come last. */
function mixResults(own: Video[], full: FullVideo[]): Result[] {
  const out: Result[] = [];
  let f = 0;
  own.forEach((video, index) => {
    out.push({ kind: "own", video, index });
    if ((index + 1) % SEARCH_FULL_EVERY === 0 && f < full.length)
      out.push({ kind: "full", video: full[f++]! });
  });
  for (; f < full.length; f++) out.push({ kind: "full", video: full[f]! });
  return out;
}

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
      const r = await searchVideos(q, signal);
      writeCache(q, r.videos);
      return r.videos;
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
    const seen = new Set<string>();
    return (fullRes.data?.pages ?? [])
      .flatMap((pg) => pg.videos)
      .filter((v) => !seen.has(v.id) && !!seen.add(v.id));
  })();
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
  const results = mixResults(videos, fullVideos);
  // A new search starts over in relevance order.
  useEffect(() => setSort("relevant"), [q]);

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
              {trends.isPending &&
                [72, 96, 64, 110, 84, 70].map((w, i) => (
                  <span
                    key={i}
                    className="h-11 animate-pulse rounded-full bg-secondary"
                    style={{ width: w }}
                  />
                ))}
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
        ) : res.isPending && !fullVideos.length ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 10 }, (_, i) => (
              <TileSkeleton key={i} />
            ))}
          </div>
        ) : res.isError && !fullVideos.length ? (
          <StatusMessage title="Search didn't work">{res.error.message}</StatusMessage>
        ) : results.length === 0 ? (
          <StatusMessage title={`No videos for “${q}”`}>
            Try a different word or a broader topic.
          </StatusMessage>
        ) : (
          <>
            <div className="mt-4 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-[24px] font-extrabold leading-tight">{q}</h1>
                <p className="text-[14px] text-muted-foreground">
                  {(fullTotal ?? 0) > fullVideos.length
                    ? `${(videos.length + (fullTotal ?? 0)).toLocaleString()}+ videos`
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
            <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {results.map((r) =>
                r.kind === "own" ? (
                  <VideoTile key={r.video.id} video={r.video} onOpen={() => setOpen(r.index)} />
                ) : (
                  <FullTile key={`e:${r.video.id}`} video={r.video} tall />
                ),
              )}
            </div>
            <div ref={moreRef} aria-hidden="true" className="h-px" />
            {fullRes.isFetchingNextPage && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <TileSkeleton key={i} />
                ))}
              </div>
            )}
          </>
        )}
      </section>
      <PlayerDialog videos={videos} index={open} onIndex={setOpen} />
    </AppShell>
  );
}
