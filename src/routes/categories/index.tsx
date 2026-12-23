import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/twitpic/AppShell";
import { Explore } from "@/components/twitpic/SeoPage";
import { CATEGORIES, canonical } from "@/lib/twitpic/seo";

const HEADING = "Porn categories";
const BLURB =
  "Every category of full-length videos on Xtube, from Asian to webcam. Each page lists the most watched videos in it, refreshed daily.";

/** /categories: every category, A to Z, linking to its page. */
export const Route = createFileRoute("/categories/")({
  head: () => ({
    meta: [
      { title: `${HEADING} — Xtube` },
      { name: "description", content: BLURB },
      { property: "og:title", content: `${HEADING} — Xtube` },
      { property: "og:description", content: BLURB },
    ],
    links: [canonical("/categories")],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const list = [...CATEGORIES].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl px-4 pb-32 pt-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[34px]">
          {HEADING}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{BLURB}</p>
        <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {list.map((c) => (
            <li key={c.slug}>
              <Link
                to="/category/$slug"
                params={{ slug: c.slug }}
                className="flex min-h-12 items-center rounded-xl bg-surface px-4 text-[15px] font-semibold hover:bg-secondary"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
        <Explore />
      </main>
    </AppShell>
  );
}
