import { describe, expect, it } from "vitest";
import { regionBlocked } from "@/lib/twitpic/regions";

describe("regions that require age verification", () => {
  it("blocks listed countries and US states only", () => {
    expect(regionBlocked("GB", null)).toBe(true);
    expect(regionBlocked("US", "TX")).toBe(true);
    expect(regionBlocked("us", "tx")).toBe(true);
    expect(regionBlocked("US", "CA")).toBe(false);
    expect(regionBlocked("US", null)).toBe(false);
    expect(regionBlocked("NL", null)).toBe(false);
    expect(regionBlocked(null, null)).toBe(false);
  });
});
