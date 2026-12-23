import { describe, expect, it } from "vitest";
import { placeOf, pornhubServes } from "@/lib/twitpic/geo";

const req = (h: Record<string, string>) => new Request("https://xtube.fit/api/ph", { headers: h });

describe("pornhubServes", () => {
  it("leaves out Ohio and the other states Pornhub has left", () => {
    for (const region of ["OH", "TX", "VA", "UT", "FL"])
      expect(pornhubServes({ country: "US", region })).toBe(false);
  });
  it("serves states without such a law", () => {
    for (const region of ["CA", "NY", "IL", "WA"])
      expect(pornhubServes({ country: "US", region })).toBe(true);
  });
  it("needs the state for a US viewer, and a place for anyone", () => {
    expect(pornhubServes({ country: "US", region: "" })).toBe(false);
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
