import { describe, expect, it } from "vitest";
import { portraitIn } from "@/lib/twitpic/performer";

describe("portraitIn", () => {
  it("reads a claimed profile's avatar", () => {
    const html = `<img id="getAvatar" class="x" src="https://ei.phncdn.com/pics/pornstars/1/a.jpg" alt="">`;
    expect(portraitIn(html)).toBe("https://ei.phncdn.com/pics/pornstars/1/a.jpg");
  });
  it("reads an unclaimed profile's header picture", () => {
    const html = `<div class="thumbImage">
                <img src="https://ei.phncdn.com/pics/pornstars/000/052/632/(m=x)thumb_1073881.jpg" alt="August Ames" />`;
    expect(portraitIn(html)).toBe(
      "https://ei.phncdn.com/pics/pornstars/000/052/632/(m=x)thumb_1073881.jpg",
    );
  });
  it("finds nothing on a page without one", () => {
    expect(portraitIn("<html></html>")).toBeNull();
  });
});
