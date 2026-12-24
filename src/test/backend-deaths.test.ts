import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { confirmedDeaths, mergeDeaths, parseDeathNews } from "../../backend/twitpic-api/parse.ts";

const item = (title: string, n: number) =>
  `<item><title>${title}</title><link>https://news.example/${n}</link><pubDate>Fri, 12 Dec 2026 0${n % 10}:00:00 GMT</pubDate></item>`;

describe("deaths in the news", () => {
  const xml = [
    item("Porn Star Chantal Danielle Dead at 31: Report - TMZ", 1),
    item("Porn star Chantal Danielle dead at 31: report - New York Post", 2),
    item("Adult Film Star Chantal Danielle Dies at 31, Boyfriend Shares Tribute - People.com", 3),
    item(
      "Porn star Dani Daniels’ husband dies by suicide, leaves several notes - The Mercury News",
      4,
    ),
    item("Adult Star Dani Daniels' Husband Shot Himself, Left 3 Suicide Notes - NDTV", 5),
    item("Adult Film Star Dead at 31, Heartbroken Boyfriend Shares Tribute - Wide Open Country", 6),
    item("Death Of Adult Film Star In Murrieta Under Investigation - Patch", 7),
    item("Porn star Jay Hefner shot to death protecting cousin - Toronto Sun", 8),
  ].join("");

  it("finds who died, never a relative or a place", () => {
    const names = parseDeathNews(xml).map((r) => r.name);
    expect(names).toEqual([
      "Chantal Danielle",
      "Chantal Danielle",
      "Chantal Danielle",
      "Jay Hefner",
    ]);
  });

  it("confirms only what two outlets report, and reads her gender", () => {
    const all = mergeDeaths([], parseDeathNews(xml));
    const ok = confirmedDeaths(all);
    expect(ok.map((d) => d.slug)).toEqual(["chantal-danielle"]);
    expect(ok[0]!.f).toBeGreaterThan(ok[0]!.m);
    expect(ok[0]!.reports.length).toBe(3);
  });

  it("reads the real feed", () => {
    let real = "";
    try {
      real = readFileSync("/tmp/claude-0/s/022019109078/scratchpad/news.xml", "utf8");
    } catch {
      return;
    }
    const names = new Set(parseDeathNews(real).map((r) => r.name));
    expect(names.has("Chantal Danielle")).toBe(true);
    expect(names.has("Dani Daniels")).toBe(false);
  });
});
