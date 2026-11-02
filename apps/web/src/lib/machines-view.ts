import type { CatalogItem, Machine } from "@agrifleet/db";
import { categoryLabelKey, formatINR, unitLabelKey } from "@agrifleet/domain";
import type { Locale, Translate } from "@agrifleet/i18n";

/** Built-in items are translated from their code; custom items show the owner's name. */
export function categoryLabel(item: CatalogItem | undefined, t: Translate): string {
  if (!item) return t("common.notSet");
  const key = item.code ? categoryLabelKey(item.code) : null;
  return key ? t(key) : (item.name ?? t("common.notSet"));
}

export function unitLabel(item: CatalogItem | undefined, t: Translate): string {
  if (!item) return t("common.notSet");
  const key = item.code ? unitLabelKey(item.code) : null;
  return key ? t(key) : (item.name ?? t("common.notSet"));
}

export function rateLabel(
  m: Machine,
  units: readonly CatalogItem[],
  t: Translate,
  locale: Locale,
): string {
  if (m.defaultRatePaise === null || m.defaultUnitId === null) return t("machines.rate.none");
  return t("machines.rate.value", {
    rate: formatINR(m.defaultRatePaise, locale),
    unit: unitLabel(
      units.find((u) => u.id === m.defaultUnitId),
      t,
    ),
  });
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Options for a select: active items plus the currently chosen one (even if hidden). */
export function selectableItems(
  items: readonly CatalogItem[],
  currentId: string | null | undefined,
  label: (i: CatalogItem) => string,
): { value: string; label: string }[] {
  return items
    .filter((i) => i.active || i.id === currentId)
    .map((i) => ({ value: i.id, label: label(i) }));
}
