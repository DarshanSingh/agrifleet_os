/**
 * Design tokens shared by web (Tailwind theme in apps/web/src/app/globals.css)
 * and mobile (task 10). Contrast pairs are verified by tests against WCAG 2.1.
 *
 * Brand emerald (#00A86B) is ~3:1 on white: fine for icons, large text, focus
 * rings and accents, NOT for body text or white-on-green small text. Text and
 * primary buttons use brand dark (#075C42) instead.
 */
export const colors = {
  brand: "#00A86B",
  brandDark: "#075C42",
  brandDarker: "#053F2E",
  brandTint: "#E6F6EF",

  canvas: "#F6F8F7",
  surface: "#FFFFFF",
  border: "#D5DED9",
  borderStrong: "#7D8C84",

  ink: "#0F1A14",
  inkMuted: "#4A5A51",
  onBrand: "#FFFFFF",

  danger: "#B42318",
  dangerTint: "#FEF3F2",
  warning: "#93370D",
  warningTint: "#FFFAEB",
  success: "#075C42",
  successTint: "#E6F6EF",
} as const;

export type ColorToken = keyof typeof colors;

/** 4px base spacing scale (px). */
export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const radius = { sm: 6, md: 10, lg: 14, full: 9999 } as const;

/** Minimum touch target (px) for gloved or dusty hands in the field. */
export const MIN_TOUCH_TARGET = 48;

/** System fonts only: no web font download on slow rural networks. */
export const fontStack =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", sans-serif';

/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => {
    const c = parseInt(h ?? "0", 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
