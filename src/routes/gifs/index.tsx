import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { GifFeed, GifTags } from "@/components/twitpic/Gifs";
import { canonical, fetchGifs, type Gif } from "@/lib/twitpic/seo";
import { markUpstreamDown } from "@/lib/twitpic/upstream";

const HEADING = "Porn GIFs: the hottest trending GIFs";
const BLURB =
  "Free porn GIFs, trending now, in 80 categories. Tap one to watch it loop, or pick a category.";

/** /gifs: trending GIFs and every category's GIF page. */
export const Route = createFileRoute("/gifs/")({
  loader: async (): Promise<{ gifs: Gif[] }> => {
    try {
      return { gifs: (await fetchGifs("")).gifs };
    } catch {
      markUpstreamDown();
      return { gifs: [] };
    }
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${HEADING} — Xtube` },
      { name: "description", content: BLURB },
      { property: "og:title", content: `${HEADING} — Xtube` },
      { property: "og:description", content: BLURB },
      ...(loaderData?.gifs[0]
        ? [{ property: "og:image", content: loaderData.gifs[0].poster }]
        : []),
    ],
    links: [canonical("/gifs")],
  }),
  component: GifsPage,
});

function GifsPage() {
  const { gifs } = Route.useLoaderData();
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {HEADING}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">
          {BLURB} Prefer stills? See the{" "}
          <Link to="/photos" className="underline">
            nude photos
          </Link>
          .
        </p>
        <GifTags />
        <GifFeed q="" first={gifs} next={2} />
        <Explore />
      </main>
    </AppShell>
  );
}
