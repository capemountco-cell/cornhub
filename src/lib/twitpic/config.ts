// The site's API is a public Supabase Edge Function (Atom project). It holds the GetXAPI key
// server-side; the browser never sees it and needs no key of its own.
export const API_BASE = "https://tbwbcxacblsasjcxqwqh.supabase.co/functions/v1/twitpic-api";

/** The site's name everywhere it is shown. A placeholder until the brand is chosen. */
export const BRAND = "Cornhub";

/** The 18+ build switch (explicit videos only, from approved creators), shared with the backend. */
export { ADULT_SITE, COINS } from "../../../backend/twitpic-api/parse.ts";
