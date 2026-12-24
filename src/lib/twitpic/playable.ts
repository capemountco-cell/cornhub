import { createServerFn } from "@tanstack/react-start";

/**
 * Whether a Pornhub video plays for this visitor, asked by xtube.fit's server at Cloudflare's edge
 * near them: Pornhub's API answers with the video there (it answers with a web page, or not at all,
 * where it doesn't serve the visitor's area), and its embed page doesn't say the owner turned
 * embedding off. True on a slow or unclear answer, so a video is only swapped on a clear "no".
 */
export const pornhubPlays = createServerFn({ method: "GET" })
  .validator((key: string) => {
    if (!/^[A-Za-z0-9]{6,24}$/.test(key)) throw new Error("Bad video key");
    return key;
  })
  .handler(async ({ data: key }) => {
    const headers = { "User-Agent": "Xtube/1.0 (video browser)" };
    try {
      const [api, embed] = await Promise.all([
        fetch(`https://www.pornhub.com/webmasters/video_by_id?id=${key}`, {
          headers: { ...headers, Accept: "application/json" },
          signal: AbortSignal.timeout(5_000),
        }),
        fetch(`https://www.pornhub.com/embed/${key}`, {
          headers: { ...headers, Accept: "text/html" },
          signal: AbortSignal.timeout(5_000),
        }).catch(() => null),
      ]);
      const text = await api.text();
      if (!text.trimStart().startsWith("{")) return false;
      const body = JSON.parse(text) as { video?: unknown };
      if (!body.video) return false;
      if (embed?.ok && /cannot be viewed here/i.test(await embed.text())) return false;
      return true;
    } catch {
      return true;
    }
  });
