import { listMachines, listMaintenance } from "@agrifleet/db";
import {
  formatDateIN,
  formatINR,
  maintenanceKindLabelKey,
  maintenanceStatusLabelKey,
} from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter } from "@/components/costs/list-filter";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { machineName } from "@/lib/jobs-view";
import { orgPageAny, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("maintenance.title") };
}

const TABS = ["open", "fixed", "all"] as const;
type Tab = (typeof TABS)[number];

export default async function MaintenancePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string; period?: string; machine?: string; voided?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.status ?? "")
    ? (sp.status as Tab)
    : "open";
  // Open repairs matter whenever they were reported, so "open" ignores the period.
  const f = listFilters({ ...sp, ...(tab === "open" && !sp.period ? { period: "all" } : {}) });
  const { membership, supabase, can } = await orgPageAny(slug, [
    "maintenance:view",
    "maintenance:log",
  ]);
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const isManager = can("maintenance:view");

  const [records, machines] = await Promise.all([
    safe(
      listMaintenance(supabase, orgId, {
        ...(tab === "all" ? {} : { status: tab }),
        ...(f.from ? { from: f.from } : {}),
        ...(f.to ? { to: f.to } : {}),
        ...(f.machineId ? { machineId: f.machineId } : {}),
        includeVoided: f.includeVoided,
      }),
    ),
    safe(listMachines(supabase, orgId, { includeRetired: true })),
  ]);
  const base = `/o/${slug}/maintenance`;
  const cost = (records ?? [])
    .filter((r) => !r.voidedAt)
    .reduce((a, r) => a + (r.costPaise ?? 0), 0);
  const tabHref = (s: Tab) => `${base}?status=${s}`;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("maintenance.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">
            {isManager ? t("maintenance.subtitle") : t("maintenance.subtitle.operator")}
          </p>
        </div>
        {can("maintenance:log") ? (
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span>{" "}
            {isManager ? t("maintenance.add") : t("maintenance.report")}
          </Link>
        ) : null}
      </header>

      <nav aria-label={t("jobs.filter.label")} className="flex flex-wrap gap-2">
        {TABS.map((s) => (
          <Link
            key={s}
            href={tabHref(s)}
            aria-current={s === tab ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${s === tab ? "border-brand-dark bg-brand-dark text-on-brand" : "border-line-strong bg-surface text-ink hover:bg-canvas"}`}
          >
            {t(`maintenance.filter.${s}`)}
          </Link>
        ))}
      </nav>
      <ListFilter
        t={t}
        action={base}
        period={f.period}
        machineId={f.machineId}
        machines={(machines ?? []).map((m) => ({ value: m.id, label: m.name }))}
        includeVoided={f.includeVoided}
        extra={{ status: tab }}
      />

      {records === null || machines === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : records.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="wrench" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("maintenance.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">
            {isManager ? t("maintenance.empty.body") : t("maintenance.empty.operator")}
          </p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {t("maintenance.count", { count: records.length })}
            </p>
            {isManager ? (
              <p className="font-semibold text-ink" data-testid="maintenance-total">
                {t("maintenance.total", { amount: formatINR(cost, locale) })}
              </p>
            ) : null}
          </div>
          <ul className="flex flex-col gap-3" data-testid="maintenance-list">
            {records.map((r) => (
              <li key={r.id}>
                <Link
                  href={`${base}/${r.id}`}
                  className={`flex flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-dark sm:flex-row sm:items-center sm:justify-between ${r.voidedAt ? "opacity-60" : ""}`}
                >
                  <div className="min-w-0">
                    <p
                      className={`truncate font-semibold text-ink ${r.voidedAt ? "line-through" : ""}`}
                    >
                      {machineName(r.machineId, machines, t)} · {t(maintenanceKindLabelKey(r.kind))}
                    </p>
                    <p className="truncate text-sm text-ink-muted">
                      {formatDateIN(r.reportedOn, locale)} · {r.description}
                    </p>
                    {r.voidedAt ? (
                      <p className="text-sm font-semibold text-danger">{t("entry.voided")}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.status === "open" ? "bg-warning-tint text-ink" : "bg-success-tint text-success"}`}
                    >
                      {t(maintenanceStatusLabelKey(r.status))}
                    </span>
                    {isManager && r.costPaise !== null ? (
                      <span className="text-[15px] font-medium text-ink">
                        {formatINR(r.costPaise, locale)}
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
