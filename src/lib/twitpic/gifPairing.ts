/** Gay, trans and solo-male words: not for the straight choice. */
const NOT_STRAIGHT =
  /\b(gay|twinks?|trans|shemale|tgirl|femboy|sissy|ladyboy|futa|solo male|male masturbation|jerk ?off|jerking|stroking|men|guys?)\b/i;

/** Words that show a woman is in it. */
const WOMAN =
  /\b(tits?|titties|boobs?|breasts?|pussy|babe|girls?|girlfriend|gf|woman|women|wife|milf|mom|ass|booty|butt|blonde|brunette|redhead|latina|ebony|asian|petite|thick|curvy|bbw|lingerie|bikini|onlyfans|teen|college|lesbian|squirt\w*|cowgirl|riding|blowjob|bj|deepthroat|facial)\b/i;

/**
 * Whether a GIF fits a pairing by its tags. Straight: none of the words above, and one that shows a
 * woman in it (a clip tagged only "Cock" or with no tags is usually a man alone).
 */
export function gifFitsPairing(tags: string[], pairing: string): boolean {
  if (pairing !== "straight") return true;
  if (tags.some((t) => NOT_STRAIGHT.test(t))) return false;
  return tags.some((t) => WOMAN.test(t));
}
