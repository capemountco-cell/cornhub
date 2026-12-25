import { describe, expect, it } from "vitest";
import { inViewOrder } from "@/lib/twitpic/mix";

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
