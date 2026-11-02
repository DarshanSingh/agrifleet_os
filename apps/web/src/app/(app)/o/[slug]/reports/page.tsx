import { listMembers, type Member } from "@agrifleet/db";
import { formatINR, formatQuantity, machineReport, operatorReport } from "@agrifleet/domain";
import type { Metadata } from "next";
import { ListFilter } from "@/components/costs/list-filter";
import { Alert } from "@/components/ui/alert";
import { listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { operatorName } from "@/lib/jobs-view";
import { unitLabel } from "@/lib/machines-view";
import { orgPageAny, safe } from "@/lib/org-page";
import { loadReportData } from "./data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("reports.title") };
}

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const { slug } = await params;
  const f = listFilters(await searchParams);
  const { membership, supabase, can } = await orgPageAny(slug, [
    "reports:operations",
    "reports:financial",
  ]);
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const range = { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}) };
  const [data, members] = await Promise.all([
    safe(loadReportData(supabase, orgId, range, can)),
    safe(listMembers(supabase, orgId)).then((m): readonly Member[] | null => m),
  ]);
  const base = `/o/${slug}/reports`;

  const header = (
    <header>
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
        {t("reports.title")}
      </h1>
      <p className="mt-1 max-w-prose text-ink-muted">{t("reports.subtitle")}</p>
    </header>
  );
  if (data === null) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      </div>
    );
  }

  const { show, machines, catalog } = data;
  const rows = machineReport(
    machines.map((m) => m.id),
    data,
  ).filter((r) => r.jobsDone > 0 || r.litres > 0 || r.repairsPaise > 0 || r.expensesPaise > 0);
  const ops = show.operators ? operatorReport(data) : [];
  const qty = (q: Readonly<Record<string, number>>) =>
    Object.entries(q)
      .map(
        ([u, n]) =>
          `${formatQuantity(n)} ${unitLabel(
            catalog.units.find((x) => x.id === u),
            t,
          )}`,
      )
      .join(", ") || "—";
  const money = (p: number) => formatINR(p, locale);
  const profitVisible = show.money && show.repairs && show.expenses;
  const sum = (
    k:
      | "workPaise"
      | "dieselPaise"
      | "repairsPaise"
      | "expensesPaise"
      | "profitPaise"
      | "jobsDone"
      | "litres",
  ) => rows.reduce((a, r) => a + r[k], 0);

  const th = "px-3 py-2 text-left text-sm font-semibold text-ink-muted";
  const td = "px-3 py-2.5 text-[15px] text-ink";
  const downloads: [string, string, boolean][] = [
    ["jobs", t("reports.download.jobs"), true],
    ["fuel", t("reports.download.fuel"), can("fuel:view")],
    ["maintenance", t("reports.download.maintenance"), can("maintenance:view")],
    ["expenses", t("reports.download.expenses"), can("finance:view")],
    ["payments", t("reports.download.payments"), can("finance:view")],
    ["dues", t("reports.download.dues"), can("finance:view")],
  ];

  return (
    <div className="flex flex-col gap-6">
      {header}
      <ListFilter
        t={t}
        action={base}
        period={f.period}
        machineId={undefined}
        machines={[]}
        includeVoided={false}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-ink">{t("reports.machines.title")}</h2>
        {rows.length === 0 ? (
          <p className="text-ink-muted">{t("reports.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
            <table className="w-full min-w-[640px]" data-testid="machine-report">
              <thead className="border-b border-line bg-canvas">
                <tr>
                  <th className={th}>{t("reports.col.machine")}</th>
                  <th className={th}>{t("reports.col.jobs")}</th>
                  <th className={th}>{t("reports.col.quantity")}</th>
                  <th className={th}>{t("reports.col.litres")}</th>
                  {show.money ? (
                    <>
                      <th className={th}>{t("reports.col.work")}</th>
                      <th className={th}>{t("reports.col.diesel")}</th>
                      {show.repairs ? <th className={th}>{t("reports.col.repairs")}</th> : null}
                      {show.expenses ? <th className={th}>{t("reports.col.expenses")}</th> : null}
                      {profitVisible ? <th className={th}>{t("reports.col.profit")}</th> : null}
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.machineId}>
                    <td className={`${td} font-semibold`}>
                      {machines.find((m) => m.id === r.machineId)?.name}
                    </td>
                    <td className={td}>{r.jobsDone}</td>
                    <td className={td}>{qty(r.quantity)}</td>
                    <td className={td}>{formatQuantity(r.litres)}</td>
                    {show.money ? (
                      <>
                        <td className={td}>{money(r.workPaise)}</td>
                        <td className={td}>{money(r.dieselPaise)}</td>
                        {show.repairs ? <td className={td}>{money(r.repairsPaise)}</td> : null}
                        {show.expenses ? <td className={td}>{money(r.expensesPaise)}</td> : null}
                        {profitVisible ? (
                          <td
                            className={`${td} font-bold ${r.profitPaise < 0 ? "text-danger" : "text-success"}`}
                          >
                            {r.profitPaise < 0 ? "− " : ""}
                            {money(Math.abs(r.profitPaise))}
                          </td>
                        ) : null}
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-line-strong bg-canvas font-semibold">
                <tr>
                  <td className={td}>{t("reports.total")}</td>
                  <td className={td}>{sum("jobsDone")}</td>
                  <td className={td} />
                  <td className={td}>{formatQuantity(sum("litres"))}</td>
                  {show.money ? (
                    <>
                      <td className={td}>{money(sum("workPaise"))}</td>
                      <td className={td}>{money(sum("dieselPaise"))}</td>
                      {show.repairs ? <td className={td}>{money(sum("repairsPaise"))}</td> : null}
                      {show.expenses ? <td className={td}>{money(sum("expensesPaise"))}</td> : null}
                      {profitVisible ? (
                        <td className={td} data-testid="report-profit">
                          {sum("profitPaise") < 0 ? "− " : ""}
                          {money(Math.abs(sum("profitPaise")))}
                        </td>
                      ) : null}
                    </>
                  ) : null}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {show.operators ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-ink">{t("reports.operators.title")}</h2>
          {ops.length === 0 ? (
            <p className="text-ink-muted">{t("reports.empty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
              <table className="w-full min-w-[520px]" data-testid="operator-report">
                <thead className="border-b border-line bg-canvas">
                  <tr>
                    <th className={th}>{t("reports.col.operator")}</th>
                    <th className={th}>{t("reports.col.jobs")}</th>
                    <th className={th}>{t("reports.col.quantity")}</th>
                    <th className={th}>{t("reports.col.litres")}</th>
                    <th className={th}>{t("reports.col.work")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {ops.map((o) => (
                    <tr key={o.operatorId ?? "none"}>
                      <td className={`${td} font-semibold`}>
                        {operatorName(o.operatorId, members, t)}
                      </td>
                      <td className={td}>{o.jobsDone}</td>
                      <td className={td}>{qty(o.quantity)}</td>
                      <td className={td}>{formatQuantity(o.litres)}</td>
                      <td className={td}>{money(o.workPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="font-semibold text-ink">{t("reports.download.title")}</h2>
        <div className="flex flex-wrap gap-2">
          {downloads
            .filter(([, , ok]) => ok)
            .map(([type, label]) => (
              <a
                key={type}
                href={`${base}/export?type=${type}&period=${f.period}`}
                download
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
              >
                ⬇ {label}
              </a>
            ))}
        </div>
      </section>
    </div>
  );
}
