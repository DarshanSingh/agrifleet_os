import { describe, expect, it } from "vitest";
import { colors, contrastRatio } from "./index";

const AA_TEXT = 4.5;
const AA_LARGE_OR_UI = 3;

describe("contrastRatio", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });
});

describe("brand colours from the product brief", () => {
  it("keep the specified values", () => {
    expect(colors.brand).toBe("#00A86B");
    expect(colors.brandDark).toBe("#075C42");
  });
});

describe("text pairs meet WCAG AA (4.5:1)", () => {
  it.each([
    ["ink on canvas", colors.ink, colors.canvas],
    ["ink on surface", colors.ink, colors.surface],
    ["muted text on surface", colors.inkMuted, colors.surface],
    ["muted text on canvas", colors.inkMuted, colors.canvas],
    ["white on primary button", colors.onBrand, colors.brandDark],
    ["white on pressed button", colors.onBrand, colors.brandDarker],
    ["link (brand dark) on surface", colors.brandDark, colors.surface],
    ["brand dark on brand tint", colors.brandDark, colors.brandTint],
    ["danger on danger tint", colors.danger, colors.dangerTint],
    ["danger on surface", colors.danger, colors.surface],
    ["warning on warning tint", colors.warning, colors.warningTint],
    ["success on success tint", colors.success, colors.successTint],
  ])("%s", (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe("non-text UI meets 3:1", () => {
  it.each([
    ["brand emerald (focus ring, icons) on surface", colors.brand, colors.surface],
    ["strong border on surface (input outline)", colors.borderStrong, colors.surface],
  ])("%s", (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_LARGE_OR_UI);
  });

  it("documents that brand emerald is NOT safe for small text on white", () => {
    expect(contrastRatio(colors.brand, colors.surface)).toBeLessThan(AA_TEXT);
  });
});
