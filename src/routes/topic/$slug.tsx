import { createFileRoute, notFound } from "@tanstack/react-router";
import { markUpstreamDown } from "@/lib/twitpic/upstream";
import { FullSection, SeoPage } from "@/components/twitpic/SeoPage";
import {
  canonical,
  fetchFullVideos,
  fetchTopicVideos,
  fullItemList,
  fullQueryFor,
  itemList,
  jsonLd,
  seoTopic,
  topicHeading,
} from "@/lib/twitpic/seo";
import type { Video } from "@/lib/twitpic/types";
import type { FullVideo } from "@/lib/twitpic/api";

/** /topic/animals etc.: a topic's most liked videos, for search engines and browsing. */
export const Route = createFileRoute("/topic/$slug")({
  loader: async ({ params }) => {
    const topic = seoTopic(params.slug);
    if (!topic) throw notFound();
    let videos: Video[] = [];
    let full: FullVideo[] = [];
    const [own, more] = await Promise.allSettled([
      fetchTopicVideos(topic.slug),
      fetchFullVideos(fullQueryFor(topic).q, 1, fullQueryFor(topic).pair),
    ]);
    if (own.status === "fulfilled") videos = own.value;
    // Renders with its links even when the list can't be read, as a 503 for search engines.
    else markUpstreamDown();
    if (more.status === "fulfilled") full = more.value.slice(0, 24);
    return { slug: topic.slug, videos, full };
  },
  head: ({ loaderData }) => {
    const topic = loaderData && seoTopic(loaderData.slug);
    if (!loaderData || !topic) return {};
    const heading = topicHeading(topic);
    const path = `/topic/${topic.slug}`;
    const description = `The most liked ${topic.name} videos on X, collected and ranked by Cornhub. Watch them in one place.`;
    return {
      meta: [
        { title: `${heading} — Cornhub` },
        { name: "description", content: description },
        { property: "og:title", content: `${heading} — Cornhub` },
        { property: "og:description", content: description },
        // Too few videos to be worth a search result yet.
        ...(loaderData.videos.length + loaderData.full.length < 4
          ? [{ name: "robots", content: "noindex, follow" }]
          : []),
        ...(loaderData.videos[0]?.video.poster
          ? [{ property: "og:image", content: loaderData.videos[0].video.poster }]
          : []),
      ],
      links: [canonical(path)],
      scripts: [
        jsonLd(itemList(heading, path, loaderData.videos)),
        ...(loaderData.full.length
          ? [jsonLd(fullItemList(`Full ${topic.name} videos`, path, loaderData.full))]
          : []),
      ],
    };
  },
  component: TopicPage,
});

function TopicPage() {
  const { slug, videos, full } = Route.useLoaderData();
  const topic = seoTopic(slug)!;
  return (
    <SeoPage
      heading={topicHeading(topic)}
      blurb={`The most liked ${topic.name} videos on X, ranked by likes. New ones are added as they go viral.`}
      videos={videos}
      empty="No videos in this topic yet."
      after={<FullSection heading={`Full ${topic.name} videos`} videos={full} />}
    />
  );
}
