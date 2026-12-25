import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { fetchPornhubPage } from "@/lib/twitpic/api";
import { AppShell } from "@/components/twitpic/AppShell";
import { CategoryChips, Explore, FullTile } from "@/components/twitpic/SeoPage";
import {
  canonical,
  categoryBySlug,
  fetchFullVideos,
  fullItemList,
  jsonLd,
  relatedCategories,
  type Category,
  type FullVideo,
} from "@/lib/twitpic/seo";

/** The words people search for a category, and the page's heading. */
const categoryHeading = (c: Category) => `${c.name} porn videos`;

const blurb = (c: Category) =>
  `${c.about}. These are the most watched full-length ${c.name.toLowerCase()} videos from Eporner and Pornhub, free to stream here and refreshed every day.`;

const dedupe = (vs: FullVideo[]) => {
  const seen = new Set<string>();
  return vs.filter((v) => !seen.has(v.id) && !!seen.add(v.id));
};

/** /category/japanese etc.: one category's most watched full videos, for search engines and browsing. */
export const Route = createFileRoute("/category/$slug")({
  loader: async ({ params }) => {
    const c = categoryBySlug(params.slug);
    if (!c) throw notFound();
    const pages = await Promise.allSettled([
      fetchFullVideos(c.q, 1, c.pair),
      fetchFullVideos(c.q, 2, c.pair),
    ]);
    const videos = dedupe(pages.flatMap((p) => (p.status === "fulfilled" ? p.value : [])));
    // Renders with its links even when the list can't be read, as a 503 for search engines.
    if (!videos.length) markUpstreamDown();
    return { slug: c.slug, videos };
  },
  head: ({ loaderData }) => {
    const c = loaderData && categoryBySlug(loaderData.slug);
    if (!loaderData || !c) return {};
    const heading = categoryHeading(c);
    const path = `/category/${c.slug}`;
    const description = blurb(c);
    return {
      meta: [
        { title: `${heading} — Xtube` },
        { name: "description", content: description },
        { property: "og:title", content: `${heading} — Xtube` },
        { property: "og:description", content: description },
        ...(loaderData.videos.length < 4 ? [{ name: "robots", content: "noindex, follow" }] : []),
        ...(loaderData.videos[0]?.thumb
          ? [{ property: "og:image", content: loaderData.videos[0].thumb }]
          : []),
      ],
      links: [canonical(path)],
      scripts: loaderData.videos.length
        ? [jsonLd(fullItemList(heading, path, loaderData.videos.slice(0, 30)))]
        : [],
    };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const { slug, videos: first } = Route.useLoaderData();
  const c = categoryBySlug(slug)!;
  const [more, setMore] = useState<FullVideo[]>([]);
  const [page, setPage] = useState(2);
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const videos = dedupe([...first, ...more]);
  const loadMore = async () => {
    setState("loading");
    try {
      // Pornhub's next page too (our backend doesn't ask Pornhub), one from each in turn.
      const [ours, ph] = await Promise.all([
        fetchFullVideos(c.q, page + 1, c.pair),
        fetchPornhubPage({ q: c.q, order: "most-popular", page: page + 1, pair: c.pair }),
      ]);
      const next = ours.flatMap((v, i) => (ph[i] ? [v, ph[i]] : [v])).concat(ph.slice(ours.length));
      setMore((m) => [...m, ...next]);
      setPage((p) => p + 1);
      setState(next.length ? "idle" : "done");
    } catch {
      setState("idle");
    }
  };
  const related = relatedCategories(c);
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {categoryHeading(c)}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{blurb(c)}</p>
        {related.length > 0 && <CategoryChips label="Related categories" list={related} />}
        {videos.length ? (
          <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => (
              <li key={v.id}>
                <FullTile video={v} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-6 rounded-2xl bg-surface px-4 py-6 text-center text-muted-foreground">
            These videos couldn't be loaded just now. Try again in a minute.
          </p>
        )}
        {videos.length > 0 && state !== "done" && (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={loadMore}
              disabled={state === "loading"}
              className="inline-flex min-h-11 items-center rounded-full bg-surface px-6 text-[15px] font-semibold hover:bg-secondary disabled:opacity-60"
            >
              {state === "loading" ? "Loading…" : "More videos"}
            </button>
          </div>
        )}
        <p className="mt-10">
          <Link to="/categories" className="text-[15px] font-semibold text-primary hover:underline">
            All categories
          </Link>
        </p>
        <Explore />
      </main>
    </AppShell>
  );
}
