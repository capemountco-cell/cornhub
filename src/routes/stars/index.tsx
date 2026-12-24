import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore, RuledHeading } from "@/components/twitpic/SeoPage";
import { canonical } from "@/lib/twitpic/seo";
import { listPerformers, type PerformerLink } from "@/lib/twitpic/performer";
import { Letters, NameGrid } from "@/components/twitpic/Performers";

const HEADING = "Pornstars: every performer's videos";
const BLURB =
  "Thousands of pornstars, one page each with their full-length videos, free on Xtube. The most " +
  "watched first, then everyone A to Z, and the performers we remember.";

/** /stars: the performers directory (the most watched, in memory, and links to A–Z). */
export const Route = createFileRoute("/stars/")({
  loader: async (): Promise<{ top: PerformerLink[]; memory: PerformerLink[] }> => {
    const [top, memory] = await Promise.all([
      listPerformers({ data: "top" }).catch(() => []),
      listPerformers({ data: "memory" }).catch(() => []),
    ]);
    return { top, memory };
  },
  head: () => ({
    meta: [
      { title: `${HEADING} — Xtube` },
      { name: "description", content: BLURB },
      { property: "og:title", content: `${HEADING} — Xtube` },
      { property: "og:description", content: BLURB },
    ],
    links: [canonical("/stars")],
  }),
  component: StarsPage,
});

function StarsPage() {
  const { top, memory } = Route.useLoaderData();
  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {HEADING}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{BLURB}</p>
        <Letters />
        <RuledHeading className="mt-8">Most watched</RuledHeading>
        <NameGrid list={top} />
        {memory.length > 0 && (
          <>
            <RuledHeading className="mt-10">In memory</RuledHeading>
            <p className="mt-1 text-[14px] text-muted-foreground">
              Performers who have died, most recent first.
            </p>
            <NameGrid list={memory.slice(0, 120)} />
          </>
        )}
        <Explore />
      </main>
    </AppShell>
  );
}
