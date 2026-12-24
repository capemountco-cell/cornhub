import { describe, expect, it } from "vitest";
import { everyOther } from "./mix";

describe("everyOther", () => {
  it("leads with a full video and alternates, then runs out the longer list", () => {
    const kinds = (o: number[], f: string[]) =>
      everyOther(o, f)
        .map((m) => m.kind[0])
        .join("");
    expect(kinds([1, 2, 3], ["a", "b", "c"])).toBe("fofofo");
    expect(kinds([1, 2, 3], ["a"])).toBe("fooo");
    expect(kinds([], ["a", "b"])).toBe("ff");
    expect(everyOther([7, 8], ["a"])[2]).toEqual({ kind: "own", video: 8, index: 1 });
  });
  it("puts two full videos before each own one on New", () => {
    expect(everyOther([1, 2], ["a", "b", "c", "d", "e"], 2).map((m) => m.video)).toEqual([
      "a",
      "b",
      1,
      "c",
      "d",
      2,
      "e",
    ]);
  });
});
