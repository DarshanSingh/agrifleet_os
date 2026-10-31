import { describe, expect, it } from "vitest";
import { formatDateIN, formatDateNumericIN, formatINR, formatLongDateIN } from "./format";
import { previewOrgSlug, slugify } from "./slug";

const SLUG_RULE = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;

describe("slugify mirrors private.slugify", () => {
  it.each([
    ["Maan Balers", "maan-balers"],
    ["  Maan   & Sons, Jind!  ", "maan-sons-jind"],
    ["मान बेलर्स", ""],
    [`${"a".repeat(39)} b`, "a".repeat(39)],
  ])("%j -> %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("never exceeds 40 characters or ends with a hyphen", () => {
    for (let n = 30; n < 60; n++) {
      const s = slugify(`${"x".repeat(n)} y z`);
      expect(s.length).toBeLessThanOrEqual(40);
      expect(s.endsWith("-")).toBe(false);
    }
  });

  it("previews 'org' when the name has no usable letters", () => {
    expect(previewOrgSlug("मान")).toBe("org");
    expect(previewOrgSlug("AB")).toBe("org");
    expect(previewOrgSlug("Maan Balers")).toBe("maan-balers");
    expect(previewOrgSlug("Maan Balers")).toMatch(SLUG_RULE);
  });
});

describe("formatINR", () => {
  it.each([
    [0, "₹0"],
    [100, "₹1"],
    [12345650, "₹1,23,456.50"],
    [1000000000, "₹1,00,00,000"],
    [-5005, "-₹50.05"],
  ])("%d paise -> %s", (paise, expected) => {
    expect(formatINR(paise)).toBe(expected);
  });

  it("handles bigint beyond Number precision", () => {
    expect(formatINR(9007199254740993n)).toBe("₹9,00,71,99,25,47,409.93");
  });
});

describe("dates in IST", () => {
  // 31 Oct 2026 20:00 UTC is already 1 Nov in India.
  const late = "2026-10-31T20:00:00Z";

  it("uses Asia/Kolkata, not UTC", () => {
    expect(formatDateNumericIN(late)).toBe("01/11/2026");
    expect(formatDateIN(late)).toMatch(/01 Nov 2026/);
  });

  it("renders Hindi month names", () => {
    expect(formatLongDateIN(late, "hi")).toMatch(/नवंबर/);
  });
});
