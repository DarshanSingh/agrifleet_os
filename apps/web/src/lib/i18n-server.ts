import "server-only";
import {
  isLocale,
  LOCALE_COOKIE,
  localeFromAcceptLanguage,
  translator,
  type Locale,
  type Translate,
} from "@agrifleet/i18n";
import { cookies, headers } from "next/headers";

/** UI language: explicit choice (cookie) first, then the browser's languages. */
export async function getLocale(): Promise<Locale> {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return localeFromAcceptLanguage((await headers()).get("accept-language"));
}

export async function getTranslator(): Promise<{ locale: Locale; t: Translate }> {
  const locale = await getLocale();
  return { locale, t: translator(locale) };
}
