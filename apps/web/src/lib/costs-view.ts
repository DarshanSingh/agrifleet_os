import type { CatalogItem, Machine } from "@agrifleet/db";
import { expenseCategoryLabelKey, formatQuantity } from "@agrifleet/domain";
import type { Translate } from "@agrifleet/i18n";
import { isPeriod, periodRange, type Period } from "@/lib/period";
import { isUuid } from "@/lib/machines-view";

export function expenseCategoryLabel(item: CatalogItem | undefined, t: Translate): string {
  if (!item) return t("common.notSet");
  const key = item.code ? expenseCategoryLabelKey(item.code) : null;
  return key ? t(key) : (item.name ?? t("common.notSet"));
}

export const litresLabel = (litres: number, t: Translate) =>
  t("fuel.totalLitres", { litres: formatQuantity(litres) });

/** Machines that can take new entries (not retired), as select options. */
export const machineOptions = (machines: readonly Machine[], keepId?: string | null) =>
  machines
    .filter((m) => m.status !== "retired" || m.id === keepId)
    .map((m) => ({ value: m.id, label: m.name }));

/** Shared list filters from the URL: period (default this month), machine, show voided. */
export function listFilters(sp: { period?: string; machine?: string; voided?: string }) {
  const period: Period = isPeriod(sp.period) ? sp.period : "thisMonth";
  const machineId = isUuid(sp.machine) ? sp.machine : undefined;
  const includeVoided = sp.voided === "1";
  return { period, machineId, includeVoided, ...periodRange(period) };
}
