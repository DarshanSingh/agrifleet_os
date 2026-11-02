import { describe, expect, it } from "vitest";
import { costSummary, expenseCategoryLabelKey, parseDecimal, pricePerLitrePaise } from "./costs";

describe("parseDecimal", () => {
  const litres = { decimals: 2, max: 5000, positive: true };
  it("parses litres", () => {
    expect(parseDecimal("40", litres)).toBe(40);
    expect(parseDecimal("40.5", litres)).toBe(40.5);
    expect(parseDecimal("1,200.25", { decimals: 2, max: 10000 })).toBe(1200.25);
  });
  it("rejects bad input", () => {
    expect(parseDecimal("0", litres)).toBeNull();
    expect(parseDecimal("40.555", litres)).toBeNull();
    expect(parseDecimal("6000", litres)).toBeNull();
    expect(parseDecimal("-1", litres)).toBeNull();
    expect(parseDecimal("abc", litres)).toBeNull();
  });
  it("allows zero when not positive", () => {
    expect(parseDecimal("0", { decimals: 1, max: 10 })).toBe(0);
  });
});

describe("costs", () => {
  it("price per litre", () => {
    expect(pricePerLitrePaise(360000, 40)).toBe(9000);
    expect(pricePerLitrePaise(null, 40)).toBeNull();
  });
  it("profit = work − diesel − repairs − expenses", () => {
    expect(
      costSummary({
        work: [300000, 540000],
        diesel: [360000, null],
        repairs: [250000],
        expenses: [50000],
      }),
    ).toEqual({
      workPaise: 840000,
      dieselPaise: 360000,
      repairsPaise: 250000,
      expensesPaise: 50000,
      profitPaise: 180000,
    });
  });
  it("labels only known heads", () => {
    expect(expenseCategoryLabelKey("labour")).toBe("expenses.category.labour");
    expect(expenseCategoryLabelKey("x")).toBeNull();
  });
});
