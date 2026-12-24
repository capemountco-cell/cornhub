import { describe, expect, it } from "vitest";
import { videoIdOf, watchParam, watchSlug } from "./seo";

describe("watch addresses", () => {
  it("puts the title's words after the id", () => {
    expect(watchParam({ id: "RROB5osdldy", title: "The Busty Inked Ecuadorian" })).toBe(
      "RROB5osdldy-the-busty-inked-ecuadorian",
    );
    expect(
      watchParam({ id: "ph-64ab12", title: "Brazzers - Jasmine & Chantal’s Movie Night!" }),
    ).toBe("ph-64ab12-brazzers-jasmine-and-chantal-s-movie-night");
  });
  it("keeps just the id when the title has no Latin words", () => {
    expect(watchParam({ id: "abc123", title: "日本語のタイトル" })).toBe("abc123");
  });
  it("cuts long titles at a word", () => {
    const s = watchSlug("word ".repeat(40));
    expect(s.length).toBeLessThanOrEqual(60);
    expect(s.endsWith("-")).toBe(false);
  });
  it("reads the id back from either form", () => {
    expect(videoIdOf("RROB5osdldy-the-busty-inked-ecuadorian")).toBe("RROB5osdldy");
    expect(videoIdOf("RROB5osdldy")).toBe("RROB5osdldy");
    expect(videoIdOf("ph-64ab12-brazzers-movie")).toBe("ph-64ab12");
    expect(videoIdOf("ph-64ab12")).toBe("ph-64ab12");
  });
});
