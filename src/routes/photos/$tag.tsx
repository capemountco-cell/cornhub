import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { PhotoFeed, PhotoTags } from "@/components/twitpic/Photos";
import { canonical, categoryBySlug, fetchPhotos, type Photo } from "@/lib/twitpic/seo";
import { markUpstreamDown } from "@/lib/twitpic/upstream";

/** /photos/<category>: that category's trending photos ("redhead nude photos", "milf pics"). */
export const Route = createFileRoute("/photos/$tag")({
  loader: async ({ params }): Promise<{ slug: string; photos: Photo[] }> => {
    const c = categoryBySlug(params.tag);
    if (!c) throw notFound();
    try {
      const [a, b] = await Promise.all([
        fetchPhotos(c.q, 1),
        fetchPhotos(c.q, 2).catch(() => null),
      ]);
      const seen = new Set<string>();
      const photos = [...a.photos, ...(b?.photos ?? [])].filter(
        (p) => !seen.has(p.id) && !!seen.add(p.id),
      );
      return { slug: c.slug, photos };
    } catch {
      markUpstreamDown();
      return { slug: c.slug, photos: [] };
    }
  },
  head: ({ loaderData }) => {
    const c = loaderData && categoryBySlug(loaderData.slug);
    if (!loaderData || !c) return {};
    const title = `${c.name} nude photos & porn pics — Xtube`;
    const description = `The hottest ${c.name.toLowerCase()} nude photos and porn pics, trending now and free on Xtube. ${loaderData.photos.length}+ photos.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(loaderData.photos.length < 4 ? [{ name: "robots", content: "noindex, follow" }] : []),
        ...(loaderData.photos[0]
          ? [{ property: "og:image", content: loaderData.photos[0].poster }]
          : []),
      ],
      links: [canonical(`/photos/${c.slug}`)],
    };
  },
  component: TagPage,
});

function TagPage() {
  const { slug, photos } = Route.useLoaderData();
  const c = categoryBySlug(slug)!;
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {c.name} nude photos
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">
          The {c.name.toLowerCase()} photos trending now. See them move in the{" "}
          <Link to="/gifs/$tag" params={{ tag: c.slug }} className="underline">
            {c.name.toLowerCase()} GIFs
          </Link>
          , or watch the full-length{" "}
          <Link to="/category/$slug" params={{ slug: c.slug }} className="underline">
            {c.name.toLowerCase()} videos
          </Link>
          .
        </p>
        <PhotoTags current={slug} />
        {photos.length ? (
          <PhotoFeed key={slug} q={c.q} first={photos} next={3} />
        ) : (
          <p className="mt-6 rounded-2xl bg-surface px-4 py-6 text-center text-muted-foreground">
            These photos couldn't be loaded just now. Try again in a minute.
          </p>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
