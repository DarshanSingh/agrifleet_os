import type { CatalogItem } from "@agrifleet/db";
import { categoryLabelKey, unitLabelKey } from "@agrifleet/domain";
import type { Translate } from "@agrifleet/i18n";

const label = (item: CatalogItem | undefined, key: (c: string) => string | null, t: Translate) => {
  if (!item) return t("common.notSet");
  const k = item.code ? key(item.code) : null;
  return k ? t(k) : (item.name ?? t("common.notSet"));
};

export const categoryName = (item: CatalogItem | undefined, t: Translate) =>
  label(item, categoryLabelKey, t);
export const unitName = (item: CatalogItem | undefined, t: Translate) =>
  label(item, unitLabelKey, t);
