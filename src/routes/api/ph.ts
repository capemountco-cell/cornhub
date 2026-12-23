import { createFileRoute } from "@tanstack/react-router";
import { API_BASE } from "@/lib/twitpic/config";
import { placeOf, pornhubServes } from "@/lib/twitpic/geo";
import {
  fullFitsPairing,
  parseEpornerOrder,
  parsePairing,
  pornhubSearchUrl,
  toPornhubVideo,
  type FullVideo,
} from "../../../backend/twitpic-api/parse.ts";

const none = (served: boolean) =>
  Response.json(
    { videos: [], served },
    { headers: { "Cache-Control": "private, no-store", Vary: "*" } },
  );

/**
 * GET /api/ph?q=&order=&page=&pair=: a page of Pornhub's search for this viewer, fetched from
 * Cloudflare's edge near them, each video's thumbnail checked by our backend. Empty where Pornhub
 * doesn't serve the viewer's state or country.
 */
export const Route = createFileRoute("/api/ph")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!pornhubServes(placeOf(request))) return none(false);
        const p = new URL(request.url).searchParams;
        if (p.get("adult") === "hide") return none(true);
        const pair = parsePairing(p.get("pair"));
        const order = parseEpornerOrder(p.get("order"));
        const page = Math.max(1, Math.min(Number(p.get("page")) || 1, 100));
        try {
          const res = await fetch(pornhubSearchUrl(p.get("q") ?? "", pair, order, page), {
            headers: { "User-Agent": "Xtube/1.0 (video browser)", Accept: "application/json" },
            signal: AbortSignal.timeout(8_000),
          });
          const text = await res.text();
          if (!res.ok || !text.trimStart().startsWith("{")) return none(false);
          const raw = (JSON.parse(text) as { videos?: unknown[] }).videos ?? [];
          const videos = raw
            .map(toPornhubVideo)
            .filter((v): v is FullVideo => !!v && fullFitsPairing(v, pair));
          if (!videos.length) return none(true);
          const vet = await fetch(`${API_BASE}?action=full_vet`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ videos: videos.map((v) => ({ id: v.id, thumb: v.thumb })) }),
            signal: AbortSignal.timeout(12_000),
          });
          const ok = new Set(((await vet.json()) as { ok?: string[] }).ok ?? []);
          return Response.json(
            { videos: videos.filter((v) => ok.has(v.id)), served: true },
            { headers: { "Cache-Control": "private, no-store", Vary: "*" } },
          );
        } catch {
          return none(true);
        }
      },
    },
  },
});
