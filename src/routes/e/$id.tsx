import { notePornhubMiss } from "@/lib/twitpic/api";
import { pornhubAtEdge } from "@/lib/twitpic/playable";

/** A title's words, for a search that finds the closest video. */
const titleWords = (t: string) =>
  t
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 5)
    .join(" ");
import { createFileRoute, Link, Navigate, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import {
  CategoryChips,
  FullLike,
  FullPlayer,
  Explore,
  FullSection,
  FullSectionSkeleton,
  FullThumb,
} from "@/components/twitpic/SeoPage";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { fetchFullRelated } from "@/lib/twitpic/api";
import { withoutRepeats } from "@/lib/twitpic/mix";
import { track } from "@/lib/twitpic/taste";
import { rememberFull, rememberedFull } from "@/lib/twitpic/fullMemory";
import { contentParams, readSettings } from "@/lib/twitpic/settings";
import { usePanic } from "@/lib/twitpic/panic";
import {
  SEO_TOPICS,
  canonical,
  compactCount,
  fetchFullReplacement,
  fetchFullVideo,
  fetchFullVideos,
  fullVideoObject,
  jsonLd,
  type FullVideo,
  categoriesOf,
  categoryBySlug,
  watchParam,
  videoIdOf,
} from "@/lib/twitpic/seo";

/** Topic pages whose name is one of this video's keywords, for links search engines can follow. */
function topicsFor(v: FullVideo) {
  const words = new Set(v.keywords.map((k) => k.toLowerCase()));
  return SEO_TOPICS.filter((t) => words.has(t.name.toLowerCase())).slice(0, 8);
}

/**
 * /e/<id>: one full-length video from Eporner or Pornhub. It plays in that site's own player (their
 * terms allow it on our pages, unmodified, with a prominent link back to the site), with the title, its
 * keywords and related videos as text and links for search engines.
 */
export const Route = createFileRoute("/e/$id")({
  loader: async ({ params }) => {
    // The address carries the title's words after the id ("RROB5osdldy-the-busty-inked-ecuadorian").
    const id = videoIdOf(params.id);
    let video: FullVideo | null = null;
    const browser = typeof window !== "undefined";
    if (id.startsWith("ph-")) {
      // Pornhub's, asked near the visitor: our backend's region is one Pornhub refuses.
      const edge = await pornhubAtEdge({ data: id.slice(3) }).catch(() => null);
      if (edge?.video && !edge.plays) {
        // Won't play for this visitor (embedding turned off): one that will takes its place.
        if (browser) notePornhubMiss();
        const hint = { title: edge.video.title, kw: edge.video.keywords.slice(0, 6) };
        const pair = browser ? contentParams(readSettings()).pair : undefined;
        const stand = await fetchFullReplacement(edge.video.id, hint, pair);
        const alt =
          stand && stand.source !== "pornhub"
            ? stand
            : await fetchFullVideos(titleWords(edge.video.title))
                .then((vs) => vs.find((v) => v.source !== "pornhub") ?? stand ?? null)
                .catch(() => stand ?? null);
        if (alt) throw redirect({ to: "/e/$id", params: { id: watchParam(alt) }, replace: true });
      } else if (edge?.video) {
        video = edge.video as unknown as FullVideo;
      } else if (edge && browser) {
        // Pornhub refused the visitor's area, or the video is gone: replaced below.
        notePornhubMiss();
      }
    } else {
      try {
        video = await fetchFullVideo(id);
      } catch {
        // The source can't answer just now: the same video elsewhere, or the closest, stands in.
      }
    }
    if (!video) {
      // Gone (or its source is down): never a "no longer available" page. The same video at
      // another source when its title is known, else the most relevant one, takes its place.
      const stand = await fetchFullReplacement(
        id,
        browser ? rememberedFull(id) : null,
        browser ? contentParams(readSettings()).pair : undefined,
      );
      if (stand) throw redirect({ to: "/e/$id", params: { id: watchParam(stand) }, replace: true });
      markUpstreamDown();
      throw redirect({ to: "/", replace: true });
    }
    // An old or bare address (just the id, or older words) moves for good to the one with the title.
    const named = watchParam(video);
    if (params.id !== named) {
      throw redirect({ to: "/e/$id", params: { id: named }, replace: true, statusCode: 301 });
    }
    const first = video.keywords.find((k) => k.length > 2) ?? "";
    const related = await fetchFullVideos(first)
      .then((vs) => vs.filter((v) => v.id !== video.id).slice(0, 12))
      .catch(() => [] as FullVideo[]);
    return { video, related };
  },
  head: ({ loaderData, params }) => {
    const v = loaderData?.video;
    if (!v) {
      return {
        meta: [
          { title: "Video not found — Xtube" },
          { name: "robots", content: "noindex, follow" },
        ],
      };
    }
    const title = `${v.title} — Xtube`;
    const description = `Watch ${v.title}${v.length ? ` (${v.length})` : ""}.${
      v.keywords.length ? ` ${v.keywords.slice(0, 8).join(", ")}.` : ""
    }`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "video.other" },
        { property: "og:image", content: v.thumb },
      ],
      links: [canonical(`/e/${watchParam(v)}`)],
      scripts: [jsonLd(fullVideoObject(v))],
    };
  },
  component: FullWatchPage,
});

function FullWatchPage() {
  const { video: v, related: firstRelated } = Route.useLoaderData();
  // In the browser, the related videos the AI and this viewer's taste pick replace the plain list
  // the page was served with (which search engines read).
  const picked = useInfiniteQuery({
    queryKey: ["full-related", v?.id],
    queryFn: ({ signal, pageParam }) => fetchFullRelated(v!, signal, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, all) =>
      last.videos.length && all.length < 10 ? all.length + 1 : undefined,
    enabled: !!v,
    staleTime: 10 * 60_000,
  });
  // Each video once, and one copy of a video uploaded twice (a later page can find some again).
  const pickedAll = useMemo(() => {
    return withoutRepeats((picked.data?.pages ?? []).flatMap((pg) => pg.videos));
  }, [picked.data]);
  // Until the picks arrive, a skeleton (not the plain list, which then jumped to the picks); the
  // plain list only if they can't be had.
  const failed = picked.isError || (picked.isSuccess && !pickedAll.length);
  const related = pickedAll.length ? pickedAll : failed ? firstRelated : null;
  // Twelve at a time: Load more shows the next twelve, fetching more when those run out.
  const [count, setCount] = useState(12);
  useEffect(() => setCount(12), [v?.id]);
  useEffect(() => {
    if (pickedAll.length < count && picked.hasNextPage && !picked.isFetchingNextPage)
      void picked.fetchNextPage();
  }, [count, pickedAll.length, picked]);
  const canMore = !!related && (related.length > count || (!failed && !!picked.hasNextPage));
  // Staying on a full video's page counts as watching it: its tags teach this viewer's taste.
  useEffect(() => {
    if (!v) return;
    rememberFull(v);
    // Opening it counts as a view (Xtube's own ranking of the most watched); 20 s, as a watch.
    track({ kind: "view", id: v.id });
    const t = setTimeout(() => track({ kind: "watch", id: v.id, value: 1 }), 20_000);
    return () => clearTimeout(t);
  }, [v]);
  const panic = usePanic();
  // The loader always finds a video (or goes home), so this is only a guard.
  if (!v) return <Navigate to="/" replace />;
  const topics = topicsFor(v);
  const categories = categoriesOf(v)
    .slice(0, 8)
    .map((slug) => categoryBySlug(slug)!);
  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-4">
        <div className="relative aspect-video w-full overflow-hidden rounded-md bg-black">
          {/* The video's thumbnail, shown while the player loads (and the page's image for search). */}
          <FullThumb video={v} box={16 / 9} fit="contain" alt={v.title} />
          {/* The source's own player, unmodified (their terms); off the page under the panic cover. */}
          {!panic && <FullPlayer video={v} />}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1
              title={v.title}
              className="truncate text-[17px] font-bold leading-snug md:text-[22px]"
            >
              {v.title}
            </h1>
            <p className="mt-1 text-[14px] text-muted-foreground">
              {[v.length, v.views ? `${compactCount(v.views)} views` : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <FullLike video={v} />
        </div>
        {/* A skeleton while the picks are found, then they fade in. */}
        {related ? (
          <div className="animate-in fade-in duration-700">
            <FullSection heading="Videos you might like" videos={related.slice(0, count)} divider />
            {canMore && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => setCount((c) => c + 12)}
                  disabled={picked.isFetchingNextPage && related.length <= count}
                  className="min-h-11 rounded-full bg-surface px-6 text-[15px] font-semibold hover:bg-secondary disabled:opacity-60"
                >
                  {picked.isFetchingNextPage && related.length <= count ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <FullSectionSkeleton heading="Videos you might like" />
        )}
        {categories.length > 0 && <CategoryChips label="Video categories" list={categories} />}
        {v.keywords.length > 0 && (
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tags">
            {v.keywords.slice(0, 16).map((k) => {
              const t = topics.find((x) => x.name.toLowerCase() === k.toLowerCase());
              return (
                <li key={k}>
                  {t ? (
                    <Link
                      to="/topic/$slug"
                      params={{ slug: t.slug }}
                      className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-[13px] font-semibold hover:bg-secondary"
                    >
                      {k}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-9 items-center rounded-full bg-surface/60 px-3 text-[13px] text-muted-foreground">
                      {k}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
