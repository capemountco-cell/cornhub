import { describe, expect, it } from "vitest";
import { placeOf, pornhubServes } from "@/lib/twitpic/geo";

const req = (h: Record<string, string>) => new Request("https://xtube.fit/api/ph", { headers: h });

describe("pornhubServes", () => {
  it("serves every US visitor, state known or not", () => {
    for (const region of ["OH", "TX", "CA", "NY", ""])
      expect(pornhubServes({ country: "US", region })).toBe(true);
  });
  it("needs a place", () => {
    expect(pornhubServes(null)).toBe(false);
    expect(placeOf(req({}))).toBeNull();
    expect(placeOf(req({ "cf-ipcountry": "XX" }))).toBeNull();
  });
  it("serves other countries but those it has left", () => {
    expect(pornhubServes({ country: "CA", region: "ON" })).toBe(true);
    expect(pornhubServes({ country: "FR", region: "" })).toBe(false);
  });
  it("reads Cloudflare's headers", () => {
    expect(placeOf(req({ "cf-ipcountry": "us", "cf-region-code": "oh" }))).toEqual({
      country: "US",
      region: "OH",
    });
  });
});
