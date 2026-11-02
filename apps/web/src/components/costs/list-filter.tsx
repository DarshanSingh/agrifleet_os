import type { Translate } from "@agrifleet/i18n";
import Link from "next/link";
import { PERIODS, type Period } from "@/lib/period";

/** GET form: period + machine. Works without JavaScript. */
export function ListFilter({
  t,
  action,
  period,
  machineId,
  machines,
  includeVoided,
  extra,
}: {
  t: Translate;
  action: string;
  period: Period;
  machineId: string | undefined;
  machines: readonly { value: string; label: string }[];
  includeVoided: boolean;
  extra?: Record<string, string>;
}) {
  const voidedHref = (() => {
    const q = new URLSearchParams({ ...extra, period });
    if (machineId) q.set("machine", machineId);
    if (!includeVoided) q.set("voided", "1");
    return `${action}?${q.toString()}`;
  })();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <form action={action} className="flex flex-wrap items-end gap-2">
        {Object.entries(extra ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {includeVoided ? <input type="hidden" name="voided" value="1" /> : null}
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t("period.label")}
          <select
            name="period"
            defaultValue={period}
            className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 font-normal"
          >
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {t(`period.${p}`)}
              </option>
            ))}
          </select>
        </label>
        {machines.length > 1 ? (
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            {t("jobs.filter.machine")}
            <select
              name="machine"
              defaultValue={machineId ?? ""}
              className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 font-normal"
            >
              <option value="">{t("entry.allMachines")}</option>
              {machines.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="submit"
          className="min-h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm font-semibold"
        >
          {t("entry.filter")}
        </button>
      </form>
      <Link href={voidedHref} className="text-sm font-semibold text-brand-dark underline">
        {includeVoided ? t("entry.hideVoided") : t("entry.showVoided")}
      </Link>
    </div>
  );
}
