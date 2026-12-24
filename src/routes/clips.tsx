import { createFileRoute, Link } from "@tanstack/react-router";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { SeoPage } from "@/components/twitpic/SeoPage";
import { SITE, canonical, fetchTrending, itemList, jsonLd } from "@/lib/twitpic/seo";
import type { Video } from "@/lib/twitpic/types";

const HEADING = "X clips — the hottest short videos on X";
const BLURB =
  "Xtube's clips: the short videos spreading fastest on X this week, ranked live and free to " +
  "watch, no sign-up. Want something longer? Full-length videos are a tap away in every category.";

/** /clips: the week's most shared clips from X, as a page search engines can read ("X clips"). */
export const Route = createFileRoute("/clips")({
  loader: async () => {
    let videos: Video[] = [];
    try {
      videos = await fetchTrending("this-week");
    } catch {
      markUpstreamDown();
    }
    return { videos };
  },
  head: ({ loaderData }) => {
    const title = "X clips — free short videos from X | Xtube";
    return {
      meta: [
        { title },
        { name: "description", content: BLURB },
        { property: "og:title", content: title },
        { property: "og:description", content: BLURB },
        { property: "og:url", content: `${SITE}/clips` },
        ...(loaderData?.videos[0]?.video.poster
          ? [{ property: "og:image", content: loaderData.videos[0].video.poster }]
          : []),
      ],
      links: [canonical("/clips")],
      scripts: [jsonLd(itemList(HEADING, "/clips", loaderData?.videos ?? []))],
    };
  },
  component: ClipsPage,
});

function ClipsPage() {
  const { videos } = Route.useLoaderData();
  return (
    <SeoPage
      heading={HEADING}
      blurb={BLURB}
      videos={videos}
      empty="The clips are refreshing. Check back in a minute."
      retry
      after={
        <p className="mt-10 text-[15px] text-muted-foreground">
          More on Xtube:{" "}
          <Link to="/trending/$period" params={{ period: "right-now" }} className="underline">
            viral right now
          </Link>
          {" · "}
          <Link to="/categories" className="underline">
            full-length videos by category
          </Link>
        </p>
      }
    />
  );
}
