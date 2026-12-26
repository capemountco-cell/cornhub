import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CATEGORIES, fetchPhotos, photoTitle, type GifOrder, type Photo } from "@/lib/twitpic/seo";
import { Spinner } from "./Spinner";
import { SortChips } from "./RedgifsExtras";

/** Photos as a grid of real pictures (with alt text, for Google Images), each linking to its page. */
export function PhotoGrid({ photos }: { photos: Photo[] }) {
  return (
    <ol className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((p) => (
        <li key={p.id}>
          <Link to="/photo/$id" params={{ id: p.id }} className="group block">
            <img
              src={p.poster}
              alt={photoTitle(p)}
              loading="lazy"
              crossOrigin="anonymous"
              referrerPolicy="no-referrer"
              width={p.width || undefined}
              height={p.height || undefined}
              className="aspect-[3/4] w-full rounded bg-surface object-cover transition-opacity group-hover:opacity-90"
            />
            <span className="mt-1 block truncate text-[13px] text-muted-foreground">
              {p.tags.slice(0, 3).join(" · ") || "Photo"}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/**
 * The page's first photos (from its loader, so search engines see them) and then, as the viewer
 * nears the end, the next pages of the same search, endlessly while RedGIFs has more.
 */
export function PhotoFeed({ q, first, next }: { q: string; first: Photo[]; next: number }) {
  // Trending (the page's first photos lead) or another sort, from its first page.
  const [order, setOrder] = useState<GifOrder>("trending");
  const sorted = order !== "trending";
  const more = useInfiniteQuery({
    queryKey: ["photos-more", q, next, order],
    queryFn: ({ pageParam }) => fetchPhotos(q, pageParam, order),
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
  const photos = [
    ...(sorted ? [] : first),
    ...(more.data?.pages ?? []).flatMap((pg) => pg.photos),
  ].filter((p) => !seen.has(p.id) && !!seen.add(p.id));
  return (
    <>
      <SortChips value={order} onChange={setOrder} />
      <PhotoGrid photos={photos} />
      <div ref={end} className="grid min-h-16 place-items-center py-6">
        {(more.isPending || isFetchingNextPage) && <Spinner label="Loading more photos" />}
      </div>
    </>
  );
}

/** Links to every category's photo page, on one line that scrolls sideways (the current one in view). */
export function PhotoTags({ current }: { current?: string }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (on && row.current)
      row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return (
    <nav
      ref={row}
      aria-label="Photo categories"
      className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4"
    >
      {CATEGORIES.map((c) => (
        <Link
          key={c.slug}
          to="/photos/$tag"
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
