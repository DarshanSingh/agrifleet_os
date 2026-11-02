import { listCatalog, listFuel, listJobs, listMembers } from "@agrifleet/db";
import {
  formatDateIN,
  formatIndianPhone,
  formatINR,
  formatQuantity,
  operatorReport,
} from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter } from "@/components/costs/list-filter";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { unitLabel } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("operators.title") };
}

export default async function OperatorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const { slug } = await params;
  const f = listFilters(await searchParams);
  const { membership, supabase, can } = await orgPage(slug, "operators:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const range = { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), limit: 5000 };

  const data = await safe(
    Promise.all([
      listMembers(supabase, orgId),
      listJobs(supabase, orgId, { ...range, status: "done" }),
      listJobs(supabase, orgId, { status: "open", limit: 5000 }),
      can("fuel:view") ? listFuel(supabase, orgId, range) : Promise.resolve([]),
      listCatalog(supabase, orgId),
    ]),
  );
  const base = `/o/${slug}/operators`;
  const header = (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t("operators.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("operators.subtitle")}</p>
      </div>
      {can("members:manage") ? (
        <Link
          href={`/o/${slug}/settings/members`}
          className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
        >
          <span aria-hidden="true">+</span> {t("operators.invite")}
        </Link>
      ) : null}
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

  const [members, done, open, fuel, catalog] = data;
  const operators = members.filter((m) => m.role === "operator");
  const report = operatorReport({ jobs: done, fuel });
  const unassignedOpen = open.filter((j) => j.operatorId === null).length;
  const qty = (q: Readonly<Record<string, number>>) =>
    Object.entries(q)
      .map(
        ([u, n]) =>
          `${formatQuantity(n)} ${unitLabel(
            catalog.units.find((x) => x.id === u),
            t,
          )}`,
      )
      .join(", ");
  const showMoney = can("jobs:manage") || can("finance:view");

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

      {unassignedOpen > 0 ? (
        <Link
          href={`/o/${slug}/jobs?status=open&operator=none`}
          className="rounded-[var(--radius-card)] border border-warning/40 bg-warning-tint px-5 py-4 font-semibold text-ink hover:border-brand-dark"
        >
          {t("operators.unassigned", { count: unassignedOpen })} · {t("operators.unassigned.view")}{" "}
          →
        </Link>
      ) : null}

      {operators.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="hard-hat" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("operators.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("operators.empty.body")}</p>
        </section>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            {t("operators.count", { count: operators.length })}
          </p>
          <ul className="grid gap-3 md:grid-cols-2" data-testid="operator-list">
            {operators.map((o) => {
              const r = report.find((x) => x.operatorId === o.userId);
              const openCount = open.filter((j) => j.operatorId === o.userId).length;
              const last = done
                .filter((j) => j.operatorId === o.userId)
                .map((j) => j.workDate)
                .sort()
                .at(-1);
              const stats: [string, string][] = [
                [t("operators.jobsDone"), String(r?.jobsDone ?? 0)],
                [t("operators.openJobs"), String(openCount)],
                ...(can("fuel:view")
                  ? ([
                      [
                        t("operators.diesel"),
                        t("fuel.totalLitres", { litres: formatQuantity(r?.litres ?? 0) }),
                      ],
                    ] as [string, string][])
                  : []),
                ...(showMoney
                  ? ([[t("operators.workValue"), formatINR(r?.workPaise ?? 0, locale)]] as [
                      string,
                      string,
                    ][])
                  : []),
              ];
              return (
                <li
                  key={o.memberId}
                  className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold text-ink">{o.fullName}</p>
                      <p className="text-sm text-ink-muted">
                        {last
                          ? t("operators.lastWork", { date: formatDateIN(last, locale) })
                          : t("operators.noWork")}
                        {o.status === "suspended" ? ` · ${t("team.status.suspended")}` : ""}
                      </p>
                    </div>
                    {o.phone ? (
                      <a
                        href={`tel:${o.phone}`}
                        className="inline-flex min-h-10 shrink-0 items-center rounded-[var(--radius-control)] border border-line-strong px-3 text-sm font-semibold text-ink hover:bg-canvas"
                        aria-label={`${t("operators.call")} ${o.fullName} (${formatIndianPhone(o.phone)})`}
                      >
                        {t("operators.call")}
                      </a>
                    ) : null}
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    {stats.map(([k, v]) => (
                      <div key={k} className="rounded-[var(--radius-control)] bg-canvas p-2.5">
                        <dt className="text-xs text-ink-muted">{k}</dt>
                        <dd className="font-bold text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {r && Object.keys(r.quantity).length > 0 ? (
                    <p className="text-sm text-ink">
                      <span className="text-ink-muted">{t("operators.work")}: </span>
                      {qty(r.quantity)}
                    </p>
                  ) : null}
                  <Link
                    href={`/o/${slug}/jobs?operator=${o.userId}`}
                    className="self-start text-sm font-semibold text-brand-dark underline"
                  >
                    {t("operators.viewJobs")}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
