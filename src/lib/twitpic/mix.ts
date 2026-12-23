/**
 * Lists mix full-length videos (Eporner, Pornhub: hundreds of thousands of them, free to show)
 * with the site's own videos from X (each costs API credits to find): a full video first, then
 * every other one. When one kind runs out, the rest of the other follows.
 */
export type Mixed<O, F> = { kind: "own"; video: O; index: number } | { kind: "full"; video: F };

export function everyOther<O, F>(own: readonly O[], full: readonly F[]): Mixed<O, F>[] {
  const out: Mixed<O, F>[] = [];
  for (let i = 0; i < Math.max(own.length, full.length); i++) {
    if (i < full.length) out.push({ kind: "full", video: full[i]! });
    if (i < own.length) out.push({ kind: "own", video: own[i]!, index: i });
  }
  return out;
}
