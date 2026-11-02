import {
  listCatalog,
  listJobs,
  listMachines,
  listMembers,
  totalsOf,
  type Member,
} from "@agrifleet/db";
import { formatDateIN, formatINR, isJobStatus } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import {
  farmerLabel,
  JOB_STATUS_STYLE,
  jobStatusLabel,
  machineName,
  operatorName,
  quantityLabel,
} from "@/lib/jobs-view";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("jobs.title") };
}

const TABS = ["all", "open", "done", "cancelled"] as const;
type Tab = (typeof TABS)[number];

export default async function JobsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string; machine?: string; operator?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, can } = await orgPage(slug, "jobs:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const tab: Tab = (TABS as readonly string[]).includes(sp.status ?? "")
    ? (sp.status as Tab)
    : "all";
  const machineFilter = isUuid(sp.machine) ? sp.machine : undefined;
  // Managers can filter by operator (from the Operators page); "none" = unassigned.
  const operatorFilter =
    sp.operator === "none" ? "none" : isUuid(sp.operator) ? sp.operator : undefined;
  const isManager = can("jobs:manage");
  const showMoney = isManager || can("finance:view");

  const [jobs, machines, catalog, members] = await Promise.all([
    safe(
      listJobs(supabase, orgId, {
        ...(tab === "all"
          ? {}
          : { status: tab === "open" ? "open" : isJobStatus(tab) ? tab : "open" }),
        ...(machineFilter ? { machineId: machineFilter } : {}),
        ...(operatorFilter === "none"
          ? { unassigned: true }
          : operatorFilter
            ? { operatorId: operatorFilter }
            : {}),
      }),
    ),
    safe(listMachines(supabase, orgId, { includeRetired: true })),
    safe(listCatalog(supabase, orgId)),
    safe(listMembers(supabase, orgId)).then((m): readonly Member[] | null => m),
  ]);
  const base = `/o/${slug}/jobs`;
  const href = (s: Tab) => {
    const q = new URLSearchParams();
    if (s !== "all") q.set("status", s);
    if (machineFilter) q.set("machine", machineFilter);
    if (operatorFilter) q.set("operator", operatorFilter);
    const qs = q.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const activeMachines = machines?.filter((m) => m.status !== "retired") ?? [];
  const canCreate = can("jobs:create") && activeMachines.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("jobs.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">
            {isManager ? t("jobs.subtitle") : t("jobs.subtitle.operator")}
          </p>
        </div>
        {canCreate ? (
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {isManager ? t("jobs.new") : t("jobs.log")}
          </Link>
        ) : null}
      </header>

      {machines !== null && activeMachines.length === 0 && can("jobs:create") ? (
        <Alert tone="info">
          {t("jobs.empty.needMachine")}{" "}
          {can("machines:manage") ? (
            <Link
              href={`/o/${slug}/machines/new`}
              className="font-semibold text-brand-dark underline"
            >
              {t("machines.add")}
            </Link>
          ) : null}
        </Alert>
      ) : null}

      {operatorFilter ? (
        <p className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-full bg-brand-tint px-3 py-1 text-sm font-semibold text-brand-dark"
            data-testid="operator-filter"
          >
            {operatorFilter === "none"
              ? t("jobs.filter.unassigned")
              : t("jobs.filter.operator", { name: operatorName(operatorFilter, members, t) })}
          </span>
          <Link
            href={tab === "all" ? base : `${base}?status=${tab}`}
            className="text-sm font-semibold text-brand-dark underline"
          >
            {t("jobs.filter.clear")}
          </Link>
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label={t("jobs.filter.label")} className="flex flex-wrap gap-2">
          {TABS.map((s) => (
            <Link
              key={s}
              href={href(s)}
              aria-current={s === tab ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${s === tab ? "border-brand-dark bg-brand-dark text-on-brand" : "border-line-strong bg-surface text-ink hover:bg-canvas"}`}
            >
              {t(`jobs.filter.${s}`)}
            </Link>
          ))}
        </nav>
        {machines && machines.length > 1 ? (
          <form action={base} className="flex items-center gap-2">
            {tab !== "all" ? <input type="hidden" name="status" value={tab} /> : null}
            {operatorFilter ? <input type="hidden" name="operator" value={operatorFilter} /> : null}
            <label htmlFor="machine-filter" className="text-sm font-semibold text-ink">
              {t("jobs.filter.machine")}
            </label>
            <select
              id="machine-filter"
              name="machine"
              defaultValue={machineFilter ?? ""}
              className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 text-ink"
            >
              <option value="">{t("jobs.filter.allMachines")}</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm font-semibold"
            >
              {t("customers.searchButton")}
            </button>
          </form>
        ) : null}
      </div>

      {jobs === null || machines === null || catalog === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : jobs.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="clipboard" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("jobs.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">
            {isManager ? t("jobs.empty.body") : t("jobs.empty.operator")}
          </p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">{t("jobs.count", { count: jobs.length })}</p>
            {showMoney ? (
              <p className="font-semibold text-ink" data-testid="jobs-total">
                {t("jobs.summary.done", {
                  amount: formatINR(totalsOf(jobs).doneAmountPaise, locale),
                })}
              </p>
            ) : null}
          </div>
          <ul className="flex flex-col gap-3" data-testid="job-list">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link
                  href={`${base}/${j.id}`}
                  className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-dark sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold text-ink">
                      {farmerLabel(j, t)}
                      {j.village ? (
                        <span className="font-normal text-ink-muted"> · {j.village}</span>
                      ) : null}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {machineName(j.machineId, machines, t)} · {formatDateIN(j.workDate, locale)}
                      {isManager ? ` · ${operatorName(j.operatorId, members, t)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${JOB_STATUS_STYLE[j.status]}`}
                    >
                      {jobStatusLabel(j.status, t)}
                    </span>
                    <span className="text-[15px] font-medium text-ink">
                      {quantityLabel(j, catalog.units, t) ?? ""}
                      {showMoney && j.amountPaise !== null
                        ? ` · ${formatINR(j.amountPaise, locale)}`
                        : ""}
                    </span>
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
