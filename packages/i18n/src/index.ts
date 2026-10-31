import { en, type Catalog, type MessageKey } from "./en";
import { hi } from "./hi";

export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "hi";

/** Cookie that stores the chosen UI language (not sensitive). */
export const LOCALE_COOKIE = "af_locale";

export const CATALOGS: Readonly<Record<Locale, Catalog>> = { en, hi };

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "hi";
}

export function isMessageKey(key: string): key is MessageKey {
  return Object.hasOwn(en, key);
}

/**
 * Translate a key. Unknown keys (e.g. a code from a newer server) fall back to
 * the generic error message instead of showing a raw key to the user.
 */
export function translate(
  locale: Locale,
  key: string,
  vars: Readonly<Record<string, string | number>> = {},
): string {
  const template = isMessageKey(key) ? CATALOGS[locale][key] : CATALOGS[locale]["errors.unknown"];
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : match,
  );
}

/** Bind a locale once: const t = translator("hi"); t("auth.signIn.title"). */
export function translator(locale: Locale) {
  return (key: string, vars?: Readonly<Record<string, string | number>>) =>
    translate(locale, key, vars);
}

export type Translate = ReturnType<typeof translator>;

/** Pick a locale from an Accept-Language header; Hindi if it's listed at all, else English. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const langs = header
    .split(",")
    .map((part) => part.split(";")[0]?.trim().toLowerCase() ?? "")
    .filter(Boolean);
  if (langs.some((l) => l === "hi" || l.startsWith("hi-"))) return "hi";
  if (langs.some((l) => l === "en" || l.startsWith("en-"))) return "en";
  return DEFAULT_LOCALE;
}

export { en, hi, type Catalog, type MessageKey };
