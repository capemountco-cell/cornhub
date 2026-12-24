/**
 * Where Pornhub has stopped serving viewers over age-verification laws, it isn't offered here
 * either: these countries. A viewer whose country can't be told gets none.
 */
const BLOCKED_COUNTRIES = new Set(["FR", "GB", "IT"]);

export type Place = { country: string; region: string };

type CfInfo = { country?: string; regionCode?: string };
type CfRequest = Request & {
  cf?: CfInfo;
  runtime?: { cloudflare?: { request?: { cf?: CfInfo } } };
};

/** Cloudflare's own facts about the visitor, wherever the server's request carries them. */
export function cfOf(...requests: (Request | undefined)[]): CfInfo | undefined {
  for (const r of requests as (CfRequest | undefined)[]) {
    const cf = r?.cf ?? r?.runtime?.cloudflare?.request?.cf;
    if (cf?.country) return cf;
  }
  return undefined;
}

export function placeOf(request: Request, cf: CfInfo | undefined = cfOf(request)): Place | null {
  const country = (cf?.country ?? request.headers.get("cf-ipcountry") ?? "").toUpperCase();
  const region = (cf?.regionCode ?? request.headers.get("cf-region-code") ?? "").toUpperCase();
  if (!country || country === "XX" || country === "T1") return null;
  return { country, region };
}

export function pornhubServes(place: Place | null): boolean {
  if (!place) return false;
  if (BLOCKED_COUNTRIES.has(place.country)) return false;
  // Every US visitor: Pornhub's own player still decides where its videos play.
  if (place.country === "US") return true;
  return true;
}
