import { describe, expect, it } from "vitest";
import { periodRange } from "./period";

describe("periodRange", () => {
  it("this and last month in IST", () => {
    const t = new Date("2026-10-31T20:00:00Z"); // 1 Nov 01:30 IST
    expect(periodRange("thisMonth", t)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(periodRange("lastMonth", t)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
  });
  it("January's last month is December of the year before", () => {
    expect(periodRange("lastMonth", new Date("2027-01-15T06:00:00Z"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });
  it("leap February", () => {
    expect(periodRange("thisMonth", new Date("2028-02-10T06:00:00Z"))).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });
  it("all has no bounds", () => expect(periodRange("all")).toEqual({}));
});
