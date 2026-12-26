import { Link } from "@tanstack/react-router";
import { gifFitsPairing } from "@/lib/twitpic/gifPairing";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CATEGORIES, fetchGifs, gifTitle, type GifOrder, type Gif } from "@/lib/twitpic/seo";
import { Spinner } from "./Spinner";
import { SortChips } from "./RedgifsExtras";

/** GIFs as a grid of their pictures, each linking to its page. */
export function GifGrid({ gifs }: { gifs: Gif[] }) {
  return (
    <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {gifs.map((g) => (
        <li key={g.id}>
          <Link to="/gif/$id" params={{ id: g.id }} className="group block">
            <GifThumb gif={g} />
            <span className="mt-1 block truncate text-[13px] text-muted-foreground">
              {g.tags.slice(0, 3).join(" · ") || "GIF"}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/**
 * The page's first GIFs (from its loader, so search engines see them) and then, as the viewer nears
 * the end, the next pages of the same search, endlessly while RedGIFs has more.
 */
export function GifFeed({ q, first, next }: { q: string; first: Gif[]; next: number }) {
  // Trending (the page's first GIFs lead) or another sort, from its first page.
  const [order, setOrder] = useState<GifOrder>("trending");
  const sorted = order !== "trending";
  const more = useInfiniteQuery({
    queryKey: ["gifs-more", q, next, order],
    queryFn: ({ pageParam }) => fetchGifs(q, pageParam, order),
    initialPageParam: sorted ? 1 : next,
    getNextPageParam: (last, _all, page) => (last.more && page < 50 ? page + 1 : undefined),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = more;
  useEffect(() => {
    const el = end.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (es) => es[0]?.isIntersecting && !isFetchingNextPage && void fetchNextPage(),
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const seen = new Set<string>();
  const gifs = [
    ...(sorted ? [] : first),
    ...(more.data?.pages ?? []).flatMap((pg) => pg.gifs),
  ].filter((g) => !seen.has(g.id) && !!seen.add(g.id));
  return (
    <>
      <SortChips value={order} onChange={setOrder} />
      <GifGrid gifs={gifs} />
      <div ref={end} className="grid min-h-16 place-items-center py-6">
        {(more.isPending || isFetchingNextPage) && <Spinner label="Loading more GIFs" />}
      </div>
    </>
  );
}

/** Links to every category's GIF page, on one line that scrolls sideways (the current one in view). */
export function GifTags({ current }: { current?: string }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (on && row.current)
      row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return (
    <nav
      ref={row}
      aria-label="GIF categories"
      className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4"
    >
      {CATEGORIES.map((c) => (
        <Link
          key={c.slug}
          to="/gifs/$tag"
          params={{ tag: c.slug }}
          aria-current={c.slug === current ? "page" : undefined}
          className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold ${
            c.slug === current
              ? "bg-primary text-primary-foreground"
              : "bg-surface hover:bg-secondary"
          }`}
        >
          {c.name}
        </Link>
      ))}
    </nav>
  );
}

/** True when a loaded picture is all but black (sampled small; RedGIFs serves it to xtube.fit with CORS). */
function isDark(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] ?? 0) + (d[i + 1] ?? 0) + (d[i + 2] ?? 0);
    return sum / (d.length / 4) / 3 < 12;
  } catch {
    return false;
  }
}

/**
 * A GIF's picture. Some GIFs fade in from black, so RedGIFs' poster (their first frame) is an empty
 * black box: those show the clip itself instead, muted and looping.
 */
function GifThumb({ gif: g }: { gif: Gif }) {
  const [dark, setDark] = useState(false);
  // Loaded for reading (CORS); should that ever fail, loaded plainly, unread.
  const [cors, setCors] = useState(true);
  const img = useRef<HTMLImageElement>(null);
  const check = () => {
    const el = img.current;
    if (el?.complete && el.naturalWidth && isDark(el)) setDark(true);
  };
  // A picture that loaded before the page came alive fired its load event unheard: checked here.
  useEffect(check, []);
  const clip = g.poster.replace(/-(poster|medium|mobile|large)\.jpg$/, "-mobile.mp4");
  const box =
    "aspect-[3/4] w-full rounded bg-surface object-cover transition-opacity group-hover:opacity-90";
  if (dark && clip !== g.poster)
    return (
      <video src={clip} muted autoPlay loop playsInline aria-label={gifTitle(g)} className={box} />
    );
  return (
    <img
      src={g.poster}
      alt={gifTitle(g)}
      loading="lazy"
      crossOrigin={cors ? "anonymous" : undefined}
      onError={() => cors && setCors(false)}
      width={g.width || undefined}
      height={g.height || undefined}
      ref={img}
      onLoad={check}
      className={box}
    />
  );
}

/**
 * "Portrait Only" on the home page: upright GIFs from RedGIFs (as on /gifs) in place of the videos,
 * which are nearly all widescreen. Sorted as the page is, endlessly while RedGIFs has more.
 */
export function PortraitGifs({ order, pairing }: { order: GifOrder; pairing: string }) {
  const q = pairing === "gay" ? "gay" : pairing === "lesbian" ? "lesbian" : "";
  const more = useInfiniteQuery({
    queryKey: ["portrait-gifs", q, order],
    queryFn: ({ pageParam }) => fetchGifs(q, pageParam, order),
    initialPageParam: 1,
    getNextPageParam: (last, _all, page) => (last.more && page < 50 ? page + 1 : undefined),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = more;
  const seen = new Set<string>();
  const gifs = (more.data?.pages ?? [])
    .flatMap((pg) => pg.gifs)
    .filter(
      (g) =>
        g.width > 0 &&
        g.height >= g.width * 0.95 &&
        gifFitsPairing(g.tags, pairing) &&
        !seen.has(g.id) &&
        !!seen.add(g.id),
    );
  useEffect(() => {
    const el = end.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (es) => es[0]?.isIntersecting && !isFetchingNextPage && void fetchNextPage(),
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, gifs.length]);
  return (
    <div className="max-md:px-2 max-md:pt-[calc(env(safe-area-inset-top)+7.5rem)] md:mt-4">
      <GifGrid gifs={gifs} />
      <div ref={end} className="grid min-h-16 place-items-center py-6">
        {(more.isPending || isFetchingNextPage) && <Spinner label="Loading GIFs" />}
      </div>
    </div>
  );
}
