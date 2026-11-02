import { describe, expect, it } from "vitest";
import {
  categoryLabelKey,
  normaliseRegistration,
  paiseToRupeesInput,
  rupeesToPaise,
  unitLabelKey,
} from "./machines";

describe("rupeesToPaise", () => {
  it.each([
    ["45", 4500],
    ["45.5", 4550],
    ["1,250.50", 125050],
    ["₹ 1,00,000", 10000000],
    ["0", 0],
    ["0.05", 5],
  ])("%s -> %d paise", (input, paise) => {
    expect(rupeesToPaise(input)).toBe(paise);
  });

  it.each(["", "abc", "-5", "1.234", "1e5", "45.", ".5", "1234567890"])("rejects %j", (input) => {
    expect(rupeesToPaise(input)).toBeNull();
  });

  it("round-trips with paiseToRupeesInput", () => {
    for (const p of [0, 5, 4500, 4550, 125050, 99999999]) {
      expect(rupeesToPaise(paiseToRupeesInput(p))).toBe(p);
    }
    expect(paiseToRupeesInput(null)).toBe("");
  });
});

describe("normaliseRegistration", () => {
  it("uppercases and strips spaces and punctuation", () => {
    expect(normaliseRegistration("hr-56 a 1234")).toBe("HR56A1234");
    expect(normaliseRegistration("  ")).toBe("");
  });
});

describe("label keys", () => {
  it("translates built-in codes and leaves custom ones to their names", () => {
    expect(categoryLabelKey("baler")).toBe("machines.category.baler");
    expect(categoryLabelKey(null)).toBeNull();
    expect(unitLabelKey("acre")).toBe("machines.unit.acre");
    expect(unitLabelKey("killa")).toBeNull();
  });
});
