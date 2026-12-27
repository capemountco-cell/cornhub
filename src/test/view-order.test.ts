import { describe, expect, it } from "vitest";
import { inViewOrder, inWindow } from "@/lib/twitpic/mix";
import { gifFitsPairing } from "@/lib/twitpic/gifPairing";

const v = (id: string, source: string, views: number) => ({ id, source, views });

describe("inViewOrder", () => {
  it("shows only what no later page can beat, most viewed first", () => {
    const page1 = [
      v("e1", "eporner", 5_600_000),
      v("p1", "pornhub", 227e6),
      v("e2", "eporner", 4_900_000),
      v("p2", "pornhub", 80e6),
    ];
    const shown = inViewOrder([page1], true);
    // Pornhub's next page can still hold videos with up to 80M views: the Eporner ones wait.
    expect(shown.map((x) => x.id)).toEqual(["p1", "p2"]);
  });

  it("shows everything, in order, once there are no more pages", () => {
    const page1 = [v("e1", "eporner", 5e6), v("p1", "pornhub", 9e6)];
    const page2 = [v("e2", "eporner", 4e6), v("p2", "pornhub", 6e6), v("p1", "pornhub", 9e6)];
    expect(inViewOrder([page1, page2], false).map((x) => x.id)).toEqual(["p1", "p2", "e1", "e2"]);
  });

  it("stops waiting for a source with no more videos", () => {
    const page1 = [v("e1", "eporner", 5e6), v("p1", "pornhub", 90e6)];
    const page2 = [v("e2", "eporner", 4e6)];
    expect(inViewOrder([page1, page2], true).map((x) => x.id)).toEqual(["p1", "e1", "e2"]);
  });
});

describe("inWindow", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const v = (id: string, added: string, views: number, rating = 0.8) => ({
    id,
    added,
    views,
    rating,
  });
  it("keeps what was added in the window, most viewed first", () => {
    const list = [
      v("old", "2026-12-01 00:00:00", 9_000_000),
      ...Array.from({ length: 8 }, (_, i) => v(`n${i}`, "2026-12-26 01:00:00", 1000 * (i + 1))),
    ];
    const out = inWindow(list, 24, "views", now);
    expect(out.map((x) => x.id)).not.toContain("old");
    expect(out[0]!.id).toBe("n7");
  });
  it("falls back to the whole list in order when too few are that new", () => {
    const list = [v("a", "2026-12-01 00:00:00", 5, 0.9), v("b", "2026-12-26 01:00:00", 9, 0.5)];
    expect(inWindow(list, 24, "rating", now).map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("gifFitsPairing", () => {
  it("keeps straight GIFs with a woman in them, not solo male or untagged ones", () => {
    expect(gifFitsPairing(["Amateur", "Big Tits"], "straight")).toBe(true);
    expect(gifFitsPairing(["Cock", "Fat Cock"], "straight")).toBe(false);
    expect(gifFitsPairing([], "straight")).toBe(false);
    expect(gifFitsPairing(["Gay", "Ass"], "straight")).toBe(false);
    expect(gifFitsPairing(["Cock"], "gay")).toBe(true);
  });
});

describe("storyIsFresh", () => {
  it("is true only for a story dated within the last 24 hours", async () => {
    const { storyIsFresh } = await import("@/lib/twitpic/panic");
    const now = new Date("2026-12-27T22:00:00Z");
    expect(storyIsFresh("Dec 27", now)).toBe(true);
    expect(storyIsFresh("Dec 26", now)).toBe(false);
    expect(storyIsFresh("Dec 22", now)).toBe(false);
    expect(storyIsFresh(undefined, now)).toBe(false);
    // Just after the new year, a late-December story is last year's (old), not next December's.
    expect(storyIsFresh("Dec 31", new Date("2027-01-01T05:00:00Z"))).toBe(false);
    expect(storyIsFresh("Dec 31", new Date("2026-12-31T20:00:00Z"))).toBe(true);
  });
});
