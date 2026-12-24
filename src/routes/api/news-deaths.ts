import { createFileRoute } from "@tanstack/react-router";

/**
 * Google News' feed for one of the fixed searches the backend's deaths job runs, read here at
 * the edge: Google doesn't answer the backend's region. Only these searches; nothing else passes.
 */
const QUERIES = [
  '"porn star" (dies OR dead OR died OR "passed away") when:14d',
  '"adult film star" (dies OR dead OR died OR "passed away") when:14d',
  '"adult star" OR "OnlyFans star" (dies OR dead OR died) when:14d',
];

export const Route = createFileRoute("/api/news-deaths")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const q = QUERIES[Number(new URL(request.url).searchParams.get("q"))];
        if (!q) return new Response("Unknown search", { status: 400 });
        // Google turns away some requests from the edge: a few tries, a moment apart.
        let r: Response | null = null;
        for (let i = 0; i < 4 && !r?.ok; i++) {
          if (i) await new Promise((ok) => setTimeout(ok, 400 * i));
          r = await fetch(
            `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`,
            {
              headers: { "User-Agent": "Mozilla/5.0 (compatible; Xtube/1.0)" },
              signal: AbortSignal.timeout(8000),
            },
          ).catch(() => null);
        }
        if (!r?.ok) return new Response("News unavailable", { status: 502 });
        return new Response(await r.text(), {
          headers: {
            "Content-Type": "application/rss+xml; charset=utf-8",
            "Cache-Control": "public, max-age=1800",
            "X-Robots-Tag": "noindex",
          },
        });
      },
    },
  },
});
