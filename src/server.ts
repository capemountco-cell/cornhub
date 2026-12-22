import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { UPSTREAM_DOWN_HEADER } from "./lib/twitpic/upstream";
import { ADULT_SITE, BRAND } from "./lib/twitpic/config";
import { regionBlocked } from "./lib/twitpic/regions";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// A page rendered without its data (the API failed) is a 503 with Retry-After: search engines
// retry it later rather than index, or "noindex", a half-empty page. People still see the page,
// which loads its data again in the browser.
function retryLaterIfUpstreamDown(response: Response): Response {
  if (!response.headers.has(UPSTREAM_DOWN_HEADER)) return response;
  const headers = new Headers(response.headers);
  headers.delete(UPSTREAM_DOWN_HEADER);
  if (response.status !== 200)
    return new Response(response.body, { status: response.status, headers });
  headers.set("retry-after", "300");
  headers.set("cache-control", "no-store");
  return new Response(response.body, { status: 503, statusText: "Service Unavailable", headers });
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
/** Where the visitor is, as the hosting edge (Cloudflare) sees it. */
function visitorRegion(request: Request): { country: string | null; region: string | null } {
  const cf = (request as Request & { cf?: { country?: string; regionCode?: string } }).cf;
  return {
    country: cf?.country ?? request.headers.get("cf-ipcountry"),
    region: cf?.regionCode ?? null,
  };
}

function notAvailableHere(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not available in your region</title></head><body style="font-family:system-ui,sans-serif;background:#000;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div style="max-width:480px"><h1>${BRAND} isn't available where you are</h1><p style="color:#aaa;line-height:1.5">The law where you live requires adult sites to verify every visitor's age with ID. We don't offer that yet, so the site is closed in your region.</p></div></body></html>`;
  return new Response(html, {
    status: 451,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    if (ADULT_SITE) {
      const { country, region } = visitorRegion(request);
      if (regionBlocked(country, region)) return notAvailableHere();
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return retryLaterIfUpstreamDown(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
