import { describe, expect, it } from "vitest";
import { isTheirs } from "@/lib/twitpic/performer";

const N = "August Ames";
describe("isTheirs", () => {
  it("keeps a video with their name in the title", () => {
    expect(isTheirs(N, { title: "BLACKED August Ames Gets An Interracial Creampie" })).toBe(true);
    expect(isTheirs(N, { title: "August Ames & Abella Danger - Don't Tell Hubby Part 2" })).toBe(
      true,
    );
  });
  it("keeps a scene the source lists them in with one or two others", () => {
    expect(
      isTheirs(N, {
        title: "Girlsway Naturally Busty Lana and August Fool Around!",
        performers: ["lana rhoades", "august ames"],
      }),
    ).toBe(true);
  });
  it("drops compilations and tag-only matches", () => {
    expect(isTheirs(N, { title: "4K Female Finishes Part 4" })).toBe(false);
    expect(
      isTheirs(N, {
        title: "TeamSkeet - Epic Compilation Busty Babes Getting Fucked",
        performers: ["a b", "august ames", "c d", "e f", "g h", "i j"],
      }),
    ).toBe(false);
    expect(
      isTheirs(N, {
        title: "BLACKED - DEFINITIVE BLACKED CLASSICS VOL.1 - The Best of 2016",
        performers: ["august ames", "x y"],
      }),
    ).toBe(false);
    expect(isTheirs(N, { title: "August Solo" })).toBe(false);
  });
});
