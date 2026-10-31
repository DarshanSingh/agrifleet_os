import { colors } from "@agrifleet/ui-tokens";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8").toLowerCase();

const CSS_NAME: Record<keyof typeof colors, string> = {
  brand: "brand",
  brandDark: "brand-dark",
  brandDarker: "brand-darker",
  brandTint: "brand-tint",
  canvas: "canvas",
  surface: "surface",
  border: "line",
  borderStrong: "line-strong",
  ink: "ink",
  inkMuted: "ink-muted",
  onBrand: "on-brand",
  danger: "danger",
  dangerTint: "danger-tint",
  warning: "warning",
  warningTint: "warning-tint",
  success: "success",
  successTint: "success-tint",
};

describe("Tailwind theme matches packages/ui-tokens", () => {
  it.each(Object.entries(CSS_NAME))("--color-%s", (token, cssName) => {
    const hex = colors[token as keyof typeof colors].toLowerCase();
    expect(css).toContain(`--color-${cssName}: ${hex};`);
  });
});
