import { createFileRoute } from "@tanstack/react-router";
import {
  PORNHUB_API,
  epornerListIn,
  fullIdParts,
  sourcePageIn,
  toFullVideo,
  toPornhubVideo,
  type FullVideo,
} from "../../../backend/twitpic-api/parse.ts";

const UA = { "User-Agent": "Mozilla/5.0 (compatible; Xtube/1.0)", "Accept-Language": "en-US" };
/** How many of the source's related videos, and of the uploader's, are looked up. */
const RELATED_MAX = 24;
const UPLOADER_MAX = 8;

async function text(url: string, headers: Record<string, string> = {}): Promise<string | null> {
  const r = await fetch(url, {
    headers: { ...UA, ...headers },
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);
  return r?.ok ? await r.text().catch(() => null) : null;
}

/** One video by its source's own API, checked as a search result is (never anything unsafe). */
async function lookUp(id: string): Promise<FullVideo | null> {
  const parts = fullIdParts(id);
  if (!parts) return null;
  const [source, key] = parts;
  if (source === "redtube") return null;
  const r = await fetch(
    source === "pornhub"
      ? `${PORNHUB_API}video_by_id?id=${key}&thumbsize=large_hd`
      : `https://www.eporner.com/api/v2/video/id/?id=${key}&thumbsize=big&format=json`,
    { headers: { ...UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000) },
  ).catch(() => null);
  const body = r?.ok
    ? ((await r.json().catch(() => null)) as Record<string, unknown> | null)
    : null;
  if (!body || Array.isArray(body)) return null;
  return source === "pornhub" ? toPornhubVideo(body["video"]) : toFullVideo(body);
}

/** lookUp, once more after a moment when the source didn't answer. */
async function lookUpTwice(id: string): Promise<FullVideo | null> {
  const v = await lookUp(id);
  if (v) return v;
  await new Promise((ok) => setTimeout(ok, 300));
  return await lookUp(id);
}

/**
 * GET /api/source-related?id=: what a full video's own page on Eporner or Pornhub says of it, read
 * here at the edge (Pornhub doesn't answer the backend's region): the performers it names, its
 * uploader, the source's own related videos in their order, and more of the uploader's videos.
 * Only those two sites, only by a video id.
 */
export const Route = createFileRoute("/api/source-related")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        const parts = fullIdParts(id);
        if (!parts || parts[0] === "redtube") return new Response("Bad id", { status: 400 });
        const [source, key] = parts;
        const html =
          source === "pornhub"
            ? await text(`https://www.pornhub.com/view_video.php?viewkey=${key}`, {
                Cookie: "age_verified=1; accessAgeDisclaimerPH=1; platform=pc",
              })
            : await text(`https://www.eporner.com/video-${key}/x/`);
        if (!html) return Response.json({ error: "Source unavailable" }, { status: 502 });
        const page = sourcePageIn(source, html);
        // Eporner's uploaders are often a studio's own account: their other uploads.
        const uploads =
          source === "eporner" && page.uploader
            ? epornerListIn(
                (await text(
                  `https://www.eporner.com/profile/${encodeURIComponent(page.uploader)}/`,
                )) ?? "",
              )
            : [];
        const relatedIds = page.related
          .map((x) => x.id)
          .filter((x) => x !== id)
          .slice(0, RELATED_MAX);
        const uploaderIds = uploads
          .map((x) => x.id)
          .filter((x) => x !== id && !relatedIds.includes(x))
          .slice(0, UPLOADER_MAX);
        // A few at a time: the sources refuse a burst.
        const ids = [...relatedIds, ...uploaderIds];
        const found: (FullVideo | null)[] = [];
        for (let i = 0; i < ids.length; i += 4) {
          found.push(...(await Promise.all(ids.slice(i, i + 4).map(lookUpTwice))));
        }
        const byId = new Map(
          found.filter((v): v is FullVideo => !!v).map((v) => [v.id, v] as const),
        );
        const same = new Set([
          ...page.related
            .filter((x) => page.uploader && x.uploader === page.uploader)
            .map((x) => x.id),
          ...uploaderIds,
        ]);
        return Response.json(
          {
            performers: page.performers,
            uploader: page.uploader,
            related: relatedIds.flatMap((x) => byId.get(x) ?? []),
            uploads: uploaderIds.flatMap((x) => byId.get(x) ?? []),
            same: [...same].filter((x) => byId.has(x)),
            // What came back from the source, to tell a changed page from a refused one.
            page: { size: html.length, title: /<title>([^<]{0,80})/.exec(html)?.[1] ?? "" },
          },
          { headers: { "Cache-Control": "public, max-age=3600" } },
        );
      },
    },
  },
});
