import { createServerFn } from "@tanstack/react-start";

/**
 * Whether a Pornhub video plays for this visitor: its embed page, fetched by xtube.fit's server at
 * Cloudflare's edge near them, holds the player's video data. Pornhub leaves it out where it
 * doesn't serve the visitor's area, and when the owner has turned embedding off. True on any
 * other failure (a slow answer), so a video is only swapped on a clear "no".
 */
export const pornhubPlays = createServerFn({ method: "GET" })
  .validator((key: string) => {
    if (!/^[A-Za-z0-9]{6,24}$/.test(key)) throw new Error("Bad video key");
    return key;
  })
  .handler(async ({ data: key }) => {
    try {
      const res = await fetch(`https://www.pornhub.com/embed/${key}`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Xtube/1.0)", Accept: "text/html" },
        signal: AbortSignal.timeout(5_000),
      });
      if (res.status === 404 || res.status === 403 || res.status === 451) return false;
      if (!res.ok) return true;
      const html = await res.text();
      if (/cannot be viewed here|not available in your (country|region|state)/i.test(html))
        return false;
      return /mediaDefinitions/.test(html);
    } catch {
      return true;
    }
  });
