import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { PhotoFeed, PhotoTags } from "@/components/twitpic/Photos";
import { canonical, fetchPhotos, type Photo } from "@/lib/twitpic/seo";
import { markUpstreamDown } from "@/lib/twitpic/upstream";

const HEADING = "Nude photos: the hottest trending porn pics";
const BLURB =
  "Free nude photos and porn pics, trending now, in 80 categories. Tap one to see it full size, or pick a category.";

/** /photos: trending photos and every category's photo page. */
export const Route = createFileRoute("/photos/")({
  loader: async (): Promise<{ photos: Photo[] }> => {
    try {
      return { photos: (await fetchPhotos("")).photos };
    } catch {
      markUpstreamDown();
      return { photos: [] };
    }
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${HEADING} — Xtube` },
      { name: "description", content: BLURB },
      { property: "og:title", content: `${HEADING} — Xtube` },
      { property: "og:description", content: BLURB },
      ...(loaderData?.photos[0]
        ? [{ property: "og:image", content: loaderData.photos[0].poster }]
        : []),
    ],
    links: [canonical("/photos")],
  }),
  component: PhotosPage,
});

function PhotosPage() {
  const { photos } = Route.useLoaderData();
  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {HEADING}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">
          {BLURB} Prefer them moving? See the{" "}
          <Link to="/gifs" className="underline">
            porn GIFs
          </Link>
          .
        </p>
        <PhotoTags />
        <PhotoFeed q="" first={photos} next={2} />
        <Explore />
      </main>
    </AppShell>
  );
}
