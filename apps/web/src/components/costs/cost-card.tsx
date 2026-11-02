import { formatINR, type CostSummary } from "@agrifleet/domain";
import type { Locale, Translate } from "@agrifleet/i18n";

/**
 * Work done vs costs for a period. Rows the viewer can't see (e.g. repairs for
 * an accountant) are left out, and profit only shows when every row is visible.
 */
export function CostCard({
  t,
  locale,
  title,
  summary,
  show,
  testId,
}: {
  t: Translate;
  locale: Locale;
  title: string;
  summary: CostSummary;
  show: { work: boolean; diesel: boolean; repairs: boolean; expenses: boolean };
  testId?: string;
}) {
  const rows: [string, number, boolean][] = [
    [t("machines.costs.work"), summary.workPaise, show.work],
    [t("machines.costs.diesel"), -summary.dieselPaise, show.diesel],
    [t("machines.costs.repairs"), -summary.repairsPaise, show.repairs],
    [t("machines.costs.expenses"), -summary.expensesPaise, show.expenses],
  ];
  const all = show.work && show.diesel && show.repairs && show.expenses;
  const profit = summary.profitPaise;
  return (
    <section
      className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
      data-testid={testId}
    >
      <h2 className="font-semibold text-ink">{title}</h2>
      <dl className="mt-3 divide-y divide-line text-[15px]">
        {rows
          .filter(([, , visible]) => visible)
          .map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="font-medium text-ink">
                {v < 0 ? "− " : ""}
                {formatINR(Math.abs(v), locale)}
              </dd>
            </div>
          ))}
        {all ? (
          <div className="flex justify-between gap-4 py-2.5 text-lg">
            <dt className="font-semibold text-ink">
              {profit >= 0 ? t("machines.costs.profit") : t("machines.costs.loss")}
            </dt>
            <dd
              className={`font-bold ${profit >= 0 ? "text-success" : "text-danger"}`}
              data-testid={testId ? `${testId}-profit` : undefined}
            >
              {formatINR(Math.abs(profit), locale)}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
