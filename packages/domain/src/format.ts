/**
 * India-specific formatting. Money is stored in paise (integers) and dates in
 * UTC; these helpers render them for Asia/Kolkata in en-IN or hi-IN.
 */

export type UiLocale = "en" | "hi";

export const TIME_ZONE = "Asia/Kolkata";

const intlLocale = (locale: UiLocale) => (locale === "hi" ? "hi-IN" : "en-IN");

/**
 * ₹ with Indian digit grouping (₹1,23,456.50). Whole rupees drop the decimals.
 * Accepts bigint so large ledgers never lose precision.
 */
export function formatINR(paise: number | bigint, locale: UiLocale = "en"): string {
  const p = typeof paise === "bigint" ? paise : BigInt(Math.round(paise));
  const negative = p < 0n;
  const abs = negative ? -p : p;
  const rupees = abs / 100n;
  const rest = Number(abs % 100n);

  const grouped = new Intl.NumberFormat(intlLocale(locale), { useGrouping: true }).format(rupees);
  const body = rest === 0 ? grouped : `${grouped}.${String(rest).padStart(2, "0")}`;
  return `${negative ? "-" : ""}₹${body}`;
}

/** 01 Nov 2026 (en) / 1 नव॰ 2026 (hi), in IST. */
export function formatDateIN(iso: string | Date, locale: UiLocale = "en"): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** Sunday, 1 November 2026 style heading date in IST. */
export function formatLongDateIN(iso: string | Date, locale: UiLocale = "en"): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** dd/mm/yyyy in IST, the numeric format used on Indian paperwork. */
export function formatDateNumericIN(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}
