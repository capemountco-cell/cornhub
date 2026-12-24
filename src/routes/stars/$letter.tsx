import { createFileRoute, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { canonical } from "@/lib/twitpic/seo";
import { listPerformers, type PerformerLink } from "@/lib/twitpic/performer";
import { Letters, NameGrid } from "@/components/twitpic/Performers";

/** /stars/a … /stars/z (and /stars/0): every performer under one letter. */
export const Route = createFileRoute("/stars/$letter")({
  loader: async ({ params }): Promise<{ letter: string; list: PerformerLink[] }> => {
    if (!/^[a-z0]$/.test(params.letter)) throw notFound();
    return { letter: params.letter, list: await listPerformers({ data: params.letter }) };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const l = loaderData.letter === "0" ? "0–9" : loaderData.letter.toUpperCase();
    const title = `Pornstars ${l}: ${loaderData.list.length} performers — Xtube`;
    const description = `Every pornstar starting with ${l}, each with a page of their full-length videos, free on Xtube.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
      links: [canonical(`/stars/${loaderData.letter}`)],
    };
  },
  component: LetterPage,
});

function LetterPage() {
  const { letter, list } = Route.useLoaderData();
  const l = letter === "0" ? "0–9" : letter.toUpperCase();
  return (
    <AppShell>
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          Pornstars: {l}
        </h1>
        <Letters current={letter} />
        <NameGrid list={list} />
        <Explore />
      </main>
    </AppShell>
  );
}
