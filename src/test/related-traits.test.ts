import { describe, expect, it } from "vitest";
import {
  rankRelated,
  relatedQueries,
  relatedTerms,
  tagsOf,
  type FullVideo,
} from "../../backend/twitpic-api/parse";

const v = (id: string, title: string, keywords: string[] = []): FullVideo => ({
  id,
  source: "eporner",
  title,
  keywords,
  views: 100_000,
  lengthSec: 600,
  length: "10:00",
  thumb: "",
  embed: "",
  url: "",
  added: "",
});

const seed = v("seed", "Busty MILF London River Fucks Stud Doctor During House Call GP2216", [
  "londonriver devilanal6 roleplay anal asstomouth gonzo busty bigboobs milf cumshot facial",
  "Busty MILF London River Fucks Stud Doctor During House Call GP2216",
]);

describe("related videos", () => {
  it("splits a run-on tag string into words", () => {
    expect(tagsOf(seed)).toContain("roleplay");
    expect(tagsOf(seed)).not.toContain(seed.title);
  });
  it("searches the watched video's defining trait", () => {
    expect(relatedQueries(seed, ["big tits"]).join(" | ")).toMatch(/milf/);
  });
  it("puts MILF videos first and JAV last for a MILF video", () => {
    const pool = [
      v("jav", "JAV Mosaic Removed UNCENSORED", ["big tits"]),
      v("indo", "Ngentot emak stw enak", ["big tits"]),
      v("milf", "Horny MILF seduces the plumber", ["milf", "big tits"]),
      v("blonde", "Busty blonde stepmom fucks the doctor", ["big tits", "roleplay"]),
    ];
    const ranked = rankRelated(seed, pool, relatedTerms(seed, ["big tits"]), new Map(), 4).map(
      (x) => x.id,
    );
    expect(ranked.slice(0, 2).sort()).toEqual(["blonde", "milf"]);
    expect(ranked.slice(2).sort()).toEqual(["indo", "jav"]);
  });
});
