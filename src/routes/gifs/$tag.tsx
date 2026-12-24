import { createFileRoute, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { GifFeed, GifTags } from "@/components/twitpic/Gifs";
import { canonical, categoryBySlug, fetchGifs, type Gif } from "@/lib/twitpic/seo";
import { markUpstreamDown } from "@/lib/twitpic/upstream";

/** /gifs/<category>: that category's trending GIFs ("blowjob gif", "milf gif"). */
export const Route = createFileRoute("/gifs/$tag")({
  loader: async ({ params }): Promise<{ slug: string; gifs: Gif[] }> => {
    const c = categoryBySlug(params.tag);
    if (!c) throw notFound();
    try {
      const [a, b] = await Promise.all([fetchGifs(c.q, 1), fetchGifs(c.q, 2).catch(() => null)]);
      const seen = new Set<string>();
      const gifs = [...a.gifs, ...(b?.gifs ?? [])].filter(
        (g) => !seen.has(g.id) && !!seen.add(g.id),
      );
      return { slug: c.slug, gifs };
    } catch {
      markUpstreamDown();
      return { slug: c.slug, gifs: [] };
    }
  },
  head: ({ loaderData }) => {
    const c = loaderData && categoryBySlug(loaderData.slug);
    if (!loaderData || !c) return {};
    const title = `${c.name} porn GIFs — Xtube`;
    const description = `The hottest ${c.name.toLowerCase()} porn GIFs, trending now and free on Xtube. ${loaderData.gifs.length}+ looping GIFs.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(loaderData.gifs.length < 4 ? [{ name: "robots", content: "noindex, follow" }] : []),
        ...(loaderData.gifs[0]
          ? [{ property: "og:image", content: loaderData.gifs[0].poster }]
          : []),
      ],
      links: [canonical(`/gifs/${c.slug}`)],
    };
  },
  component: TagPage,
});

function TagPage() {
  const { slug, gifs } = Route.useLoaderData();
  const c = categoryBySlug(slug)!;
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {c.name} porn GIFs
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">
          The {c.name.toLowerCase()} GIFs trending now. Want the whole scene? See the full-length{" "}
          <a href={`/category/${c.slug}`} className="underline">
            {c.name.toLowerCase()} videos
          </a>
          .
        </p>
        <GifTags current={slug} />
        {gifs.length ? (
          <GifFeed key={slug} q={c.q} first={gifs} next={3} />
        ) : (
          <p className="mt-6 rounded-2xl bg-surface px-4 py-6 text-center text-muted-foreground">
            These GIFs couldn't be loaded just now. Try again in a minute.
          </p>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
