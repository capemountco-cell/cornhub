import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore, RuledHeading } from "@/components/twitpic/SeoPage";
import { GifGrid } from "@/components/twitpic/Gifs";
import { LoadMore, TagLinks } from "@/components/twitpic/RedgifsExtras";
import { useRelatedRedgifs } from "@/lib/twitpic/redgifsRelated";
import {
  CATEGORIES,
  SITE,
  canonical,
  fetchGif,
  fetchGifs,
  gifTitle,
  jsonLd,
  type Gif,
} from "@/lib/twitpic/seo";

/** The category a GIF's tags name, for its related GIFs and links. */
function categoryOf(g: Gif) {
  const tags = new Set(g.tags.map((t) => t.toLowerCase()));
  return CATEGORIES.find((c) => tags.has(c.name.toLowerCase()) || tags.has(c.q.toLowerCase()));
}

/** /gif/<id>: one GIF, looping in RedGIFs' own player, with its tags and related GIFs. */
export const Route = createFileRoute("/gif/$id")({
  loader: async ({ params }): Promise<{ gif: Gif; related: Gif[] }> => {
    const gif = await fetchGif(params.id).catch(() => null);
    if (!gif) throw notFound();
    const c = categoryOf(gif);
    const related = await fetchGifs(c?.q ?? gif.tags[0] ?? "")
      .then((r) => r.gifs.filter((g) => g.id !== gif.id).slice(0, 12))
      .catch(() => [] as Gif[]);
    return { gif, related };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { gif } = loaderData;
    const title = gifTitle(gif);
    const path = `/gif/${gif.id}`;
    const description = `${title}: free porn GIF${gif.user ? ` by ${gif.user}` : ""} on Xtube. Tags: ${gif.tags.join(", ")}.`;
    return {
      meta: [
        { title: `${title} — Xtube` },
        { name: "description", content: description },
        { property: "og:title", content: `${title} — Xtube` },
        { property: "og:description", content: description },
        { property: "og:image", content: gif.poster },
        { property: "og:url", content: `${SITE}${path}` },
      ],
      links: [canonical(path)],
      scripts: [
        jsonLd({
          "@context": "https://schema.org",
          "@type": "ImageObject",
          name: title,
          contentUrl: gif.poster,
          thumbnailUrl: gif.poster,
          url: `${SITE}${path}`,
          ...(gif.width ? { width: gif.width, height: gif.height } : {}),
          keywords: gif.tags.join(", "),
          isFamilyFriendly: false,
        }),
      ],
    };
  },
  component: GifPage,
});

function GifPage() {
  const { gif, related } = Route.useLoaderData();
  // GIFs sharing its tags, 12 at a time (the category's trending ones until they arrive).
  const more = useRelatedRedgifs(gif.id, "g", related);
  const c = categoryOf(gif);
  const tall = gif.height > gif.width;
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl px-4 pb-32 pt-6">
        <h1 className="text-[24px] font-extrabold leading-tight tracking-tight md:text-[30px]">
          {gifTitle(gif)}
        </h1>
        <div
          className={`mx-auto mt-4 overflow-hidden rounded-md bg-black ${tall ? "max-w-sm" : ""}`}
          style={{
            aspectRatio: gif.width && gif.height ? `${gif.width} / ${gif.height}` : "16 / 9",
          }}
        >
          <iframe
            src={`https://www.redgifs.com/ifr/${gif.id}`}
            title={gifTitle(gif)}
            allow="autoplay; fullscreen"
            loading="lazy"
            className="size-full border-0"
          />
        </div>
        <p className="mt-3 text-[14px] text-muted-foreground">
          {gif.user && <>By {gif.user} · </>}
          <a
            href={`https://www.redgifs.com/watch/${gif.id}`}
            target="_blank"
            rel="noopener nofollow"
            className="underline"
          >
            On RedGIFs
          </a>
          {c && (
            <>
              {" · "}
              <Link to="/gifs/$tag" params={{ tag: c.slug }} className="underline">
                More {c.name.toLowerCase()} GIFs
              </Link>
              {" · "}
              <Link to="/category/$slug" params={{ slug: c.slug }} className="underline">
                Full {c.name.toLowerCase()} videos
              </Link>
            </>
          )}
        </p>
        <TagLinks tags={gif.tags} kind="gifs" />
        {more.shown.length > 0 && (
          <section className="mt-8">
            <RuledHeading>More like this</RuledHeading>
            <GifGrid gifs={more.shown} />
            {more.canMore && (
              <LoadMore label="Load more GIFs" onClick={more.more} loading={more.loading} />
            )}
          </section>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
