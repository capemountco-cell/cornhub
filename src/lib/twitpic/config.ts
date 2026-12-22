// The site's API is a public Supabase Edge Function (Atom project). It holds the GetXAPI key
// server-side; the browser never sees it and needs no key of its own.
export const API_BASE = "https://tbwbcxacblsasjcxqwqh.supabase.co/functions/v1/twitpic-api";

/** The site's name everywhere it is shown. A placeholder until the brand is chosen. */
export const BRAND = "Cornhub";

/** This is the 18+ build: explicit videos only, always shown, from approved creators. */
export const ADULT_SITE = true;
