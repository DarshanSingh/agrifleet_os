import { describe, expect, it } from "vitest";
import {
  formatIndianPhone,
  formatQuantity,
  jobAmountPaise,
  monthStartIST,
  nextJobStatuses,
  normaliseIndianPhone,
  parseQuantityThousandths,
  todayIST,
} from "./jobs";

describe("nextJobStatuses", () => {
  it("lets operators only move forward", () => {
    expect(nextJobStatuses("booked", false)).toEqual(["in_progress", "done"]);
    expect(nextJobStatuses("in_progress", false)).toEqual(["done"]);
    expect(nextJobStatuses("done", false)).toEqual([]);
    expect(nextJobStatuses("cancelled", false)).toEqual([]);
  });
  it("lets managers go anywhere else", () => {
    expect(nextJobStatuses("done", true)).toEqual(["booked", "in_progress", "cancelled"]);
  });
});

describe("quantities and amounts", () => {
  it("parses up to 3 decimals", () => {
    expect(parseQuantityThousandths("2.5")).toBe(2500);
    expect(parseQuantityThousandths(" 1,200 ")).toBe(1_200_000);
    expect(parseQuantityThousandths("0.125")).toBe(125);
    expect(parseQuantityThousandths("1.2345")).toBeNull();
    expect(parseQuantityThousandths("-1")).toBeNull();
    expect(parseQuantityThousandths("abc")).toBeNull();
    expect(parseQuantityThousandths("1000001")).toBeNull();
  });
  it("matches the database's rounding", () => {
    expect(jobAmountPaise(2500, 120000)).toBe(300000); // 2.5 acre × ₹1,200
    expect(jobAmountPaise(120000, 4500)).toBe(540000); // 120 bales × ₹45
    expect(jobAmountPaise(333, 100)).toBe(33); // 0.333 × ₹1 = 33.3 paise
    expect(jobAmountPaise(335, 100)).toBe(34); // 33.5 -> 34
    expect(jobAmountPaise(1_000_000_000, 100_000_000)).toBe(100_000_000_000_000);
  });
  it("formats quantities without trailing zeros", () => {
    expect(formatQuantity(2.5)).toBe("2.5");
    expect(formatQuantity(120)).toBe("120");
    expect(formatQuantity(0.125)).toBe("0.125");
  });
});

describe("phones", () => {
  it.each([
    ["98123 45678", "+919812345678"],
    ["+91-98123-45678", "+919812345678"],
    ["919812345678", "+919812345678"],
    ["09812345678", "+919812345678"],
    ["00919812345678", "+919812345678"],
  ])("%s", (raw, e164) => expect(normaliseIndianPhone(raw)).toBe(e164));
  it("rejects landlines and short numbers", () => {
    expect(normaliseIndianPhone("1234567890")).toBeNull();
    expect(normaliseIndianPhone("98123")).toBeNull();
  });
  it("formats for display", () => expect(formatIndianPhone("+919812345678")).toBe("98123 45678"));
});

describe("dates in India", () => {
  it("uses IST, not UTC", () => {
    // 20:00 UTC on 31 Oct is 01:30 IST on 1 Nov.
    const t = new Date("2026-10-31T20:00:00Z");
    expect(todayIST(t)).toBe("2026-11-01");
    expect(monthStartIST(t)).toBe("2026-11-01");
  });
});
