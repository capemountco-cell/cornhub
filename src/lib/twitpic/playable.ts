import { createServerFn } from "@tanstack/react-start";
import { API_BASE } from "./config";
import { toPornhubVideo, type FullVideo } from "../../../backend/twitpic-api/parse.ts";

export type PornhubAtEdge = {
  /** The video, its thumbnail checked; null if Pornhub didn't give it or it failed the check. */
  video: FullVideo | null;
  /** Whether it plays for this visitor: Pornhub serves their area and embedding is on. */
  plays: boolean;
};

/**
 * A Pornhub video as this visitor would get it, asked by xtube.fit's server at Cloudflare's edge
 * near them (our backend's region is one Pornhub refuses). Pornhub's API answers with a web page,
 * or not at all, where it doesn't serve the visitor's area; its embed page says when the owner
 * turned embedding off. The thumbnail goes through the backend's check before it is shown.
 */
export const pornhubAtEdge = createServerFn({ method: "GET" })
  .validator((key: string) => {
    if (!/^[A-Za-z0-9]{6,24}$/.test(key)) throw new Error("Bad video key");
    return key;
  })
  .handler(async ({ data: key }): Promise<PornhubAtEdge> => {
    const headers = { "User-Agent": "Xtube/1.0 (video browser)" };
    const [api, embed] = await Promise.all([
      fetch(`https://www.pornhub.com/webmasters/video_by_id?id=${key}&thumbsize=large_hd`, {
        headers: { ...headers, Accept: "application/json" },
        signal: AbortSignal.timeout(6_000),
      }),
      fetch(`https://www.pornhub.com/embed/${key}`, {
        headers: { ...headers, Accept: "text/html" },
        signal: AbortSignal.timeout(6_000),
      }).catch(() => null),
    ]);
    const text = await api.text();
    if (!text.trimStart().startsWith("{")) return { video: null, plays: false };
    const video = toPornhubVideo((JSON.parse(text) as { video?: unknown }).video);
    if (!video) return { video: null, plays: false };
    const vet = await fetch(`${API_BASE}?action=full_vet`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videos: [{ id: video.id, thumb: video.thumb }] }),
      signal: AbortSignal.timeout(10_000),
    });
    const ok = (((await vet.json()) as { ok?: string[] }).ok ?? []).includes(video.id);
    if (!ok) return { video: null, plays: false };
    const off = !!embed?.ok && /cannot be viewed here/i.test(await embed.text());
    return { video, plays: !off };
  });
