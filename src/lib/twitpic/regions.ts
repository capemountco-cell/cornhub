/**
 * Places whose laws require ID-based age verification for adult sites. Until the site has an age
 * verification provider, visitors there get a "not available" page (HTTP 451) instead.
 *
 * This list reflects laws known as of 2025–2026 and changes often: have it checked by a lawyer
 * and keep it up to date. Countries are ISO 3166-1 codes; US states are their postal codes.
 */
export const BLOCKED_COUNTRIES: ReadonlySet<string> = new Set([
  "GB", // Online Safety Act
  "FR", // SREN law (Arcom)
  "IT", // AGCOM age verification
  "DE", // youth protection (KJM)
  "AU", // online safety codes
]);

export const BLOCKED_US_STATES: ReadonlySet<string> = new Set([
  "AL",
  "AR",
  "AZ",
  "FL",
  "GA",
  "ID",
  "IN",
  "KS",
  "KY",
  "LA",
  "MO",
  "MS",
  "MT",
  "NC",
  "ND",
  "NE",
  "OH",
  "OK",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VA",
  "WY",
]);

/** Whether a visitor from this country (and US state) must not be served without verification. */
export function regionBlocked(country: string | null, region: string | null): boolean {
  if (!country) return false;
  const c = country.toUpperCase();
  if (BLOCKED_COUNTRIES.has(c)) return true;
  return c === "US" && !!region && BLOCKED_US_STATES.has(region.toUpperCase());
}
