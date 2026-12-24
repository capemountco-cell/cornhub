/**
 * Lists mix full-length videos (Eporner, Pornhub: hundreds of thousands of them, free to show)
 * with the site's own videos from X (each costs API credits to find): a full video first, then
 * every other one. When one kind runs out, the rest of the other follows.
 */
export type Mixed<O, F> = { kind: "own"; video: O; index: number } | { kind: "full"; video: F };

export function everyOther<O, F>(
  own: readonly O[],
  full: readonly F[],
  /** Full videos placed before each of the site's own (2 on New: the newest uploads lead). */
  fullPerOwn = 1,
): Mixed<O, F>[] {
  const out: Mixed<O, F>[] = [];
  let f = 0;
  for (let i = 0; i < own.length || f < full.length; i++) {
    for (let k = 0; k < fullPerOwn && f < full.length; k++)
      out.push({ kind: "full", video: full[f++]! });
    if (i < own.length) out.push({ kind: "own", video: own[i]!, index: i });
  }
  return out;
}
