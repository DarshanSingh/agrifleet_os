import { listJobs, listMachines, totalsOf, type Job, type Machine } from "@agrifleet/db";
import {
  formatDateIN,
  formatINR,
  formatLongDateIN,
  hasPermission,
  monthStartIST,
  ROLE_LABEL_KEYS,
  todayIST,
} from "@agrifleet/domain";
import { farmerLabel, JOB_STATUS_STYLE, jobStatusLabel } from "@/lib/jobs-view";
import { CostCard } from "@/components/costs/cost-card";
import { loadCostSummary } from "@/lib/cost-summary";
import { periodRange } from "@/lib/period";
import { listMaintenance, listPayments, listReceivables } from "@agrifleet/db";
import type { Metadata } from "next";
import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { buildNav, getOrgContext } from "@/lib/org-context";
import { getSessionContext } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("nav.dashboard") };
}

const STATE_KEYS: Record<string, string> = { HR: "org.state.HR", PB: "org.state.PB" };

export default async function DashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await getOrgContext(slug);
  const { supabase } = await getSessionContext();
  const { locale, t } = await getTranslator();

  // RLS limits both queries to this organization.
  const [{ data: org, error }, machines] = await Promise.all([
    supabase
      .from("organizations")
      .select("state_code, district, currency, timezone, created_at")
      .eq("id", membership.organizationId)
      .maybeSingle(),
    listMachines(supabase, membership.organizationId).then(
      (d): readonly Machine[] | null => d,
      () => null,
    ),
  ]);
  // RLS scopes jobs: operators get only their own.
  const today = todayIST();
  const [monthJobs, openJobs] = await Promise.all([
    listJobs(supabase, membership.organizationId, { from: monthStartIST(), limit: 1000 }).then(
      (d): readonly Job[] | null => d,
      () => null,
    ),
    listJobs(supabase, membership.organizationId, { status: "open", limit: 1000 }).then(
      (d): readonly Job[] | null => d,
      () => null,
    ),
  ]);
  const showMoney =
    hasPermission(membership.role, "jobs:manage") || hasPermission(membership.role, "finance:view");
  const jobsHref = `/o/${slug}/jobs`;
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(membership.role, p);
  const [costs, openRepairs] = await Promise.all([
    loadCostSummary(supabase, membership.organizationId, periodRange("thisMonth"), can).catch(
      () => null,
    ),
    can("maintenance:view")
      ? listMaintenance(supabase, membership.organizationId, { status: "open" }).then(
          (d) => d.length,
          () => null,
        )
      : Promise.resolve(null),
  ]);
  const dues = can("finance:view")
    ? await Promise.all([
        listReceivables(supabase, membership.organizationId),
        listPayments(supabase, membership.organizationId, periodRange("thisMonth")),
      ]).then(
        ([r, p]) => ({
          due: r.reduce((a, x) => a + Math.max(0, x.balancePaise), 0),
          collected: p.reduce((a, x) => a + x.amountPaise, 0),
        }),
        () => null,
      )
    : null;
  // A full money picture (incl. profit) only for roles that see every cost.
  const fullMoney = costs !== null && costs.show.expenses && costs.show.repairs;
  const canManageMachines = hasPermission(membership.role, "machines:manage");
  const machinesHref = `/o/${slug}/machines`;

  const upcoming = buildNav(membership.role, slug, t).all.filter((i) => i.soon);
  const stateLabel = org?.state_code
    ? STATE_KEYS[org.state_code]
      ? t(STATE_KEYS[org.state_code] ?? "")
      : org.state_code
    : t("common.notSet");

  return (
    <div className="flex flex-col gap-6">
      <section>
        <p className="text-sm text-ink-muted">
          {t("dashboard.today", { date: formatLongDateIN(new Date(), locale) })}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {membership.organizationName}
        </h1>
        <p className="mt-2 inline-flex rounded-full bg-brand-tint px-3 py-1 text-sm font-semibold text-brand-dark">
          {t("dashboard.yourRole", { role: t(ROLE_LABEL_KEYS[membership.role]) })}
        </p>
      </section>

      {machines === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : machines.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
              <NavIcon name="tractor" className="size-6" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-ink">{t("dashboard.empty.title")}</h2>
              <p className="mt-1 max-w-prose text-ink-muted">{t("dashboard.empty.body")}</p>
              {canManageMachines ? (
                <Link
                  href={`${machinesHref}/new`}
                  className="mt-4 inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
                >
                  {t("dashboard.machines.addFirst")}
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-labelledby="dash-machines"
          className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="dash-machines" className="font-semibold text-ink">
              {t("dashboard.machines.title")}
            </h2>
            <Link href={machinesHref} className="text-sm font-semibold text-brand-dark underline">
              {t("dashboard.machines.viewAll")}
            </Link>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3" data-testid="machine-stats">
            {(
              [
                ["dashboard.machines.total", machines.length],
                ["dashboard.machines.active", machines.filter((m) => m.status === "active").length],
                [
                  "dashboard.machines.inRepair",
                  machines.filter((m) => m.status === "in_repair").length,
                ],
              ] as const
            ).map(([k, n]) => (
              <div key={k} className="rounded-[var(--radius-control)] bg-canvas p-3">
                <dt className="text-sm text-ink-muted">{t(k)}</dt>
                <dd className="mt-1 text-2xl font-bold text-ink">{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {monthJobs === null || openJobs === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : machines && machines.length > 0 ? (
        <section
          aria-labelledby="dash-jobs"
          className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="dash-jobs" className="font-semibold text-ink">
              {t("dashboard.jobs.title")}
            </h2>
            <Link href={jobsHref} className="text-sm font-semibold text-brand-dark underline">
              {t("dashboard.jobs.viewAll")}
            </Link>
          </div>
          <dl
            className={`mt-3 grid gap-3 ${showMoney ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}
            data-testid="job-stats"
          >
            {(
              [
                [
                  "dashboard.jobs.today",
                  String(
                    monthJobs.filter((j) => j.workDate === today && j.status !== "cancelled")
                      .length,
                  ),
                ],
                ["dashboard.jobs.open", String(openJobs.length)],
                ...(showMoney
                  ? ([
                      [
                        "dashboard.jobs.monthAmount",
                        formatINR(totalsOf(monthJobs).doneAmountPaise, locale),
                      ],
                    ] as const)
                  : []),
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-[var(--radius-control)] bg-canvas p-3">
                <dt className="text-sm text-ink-muted">{t(k)}</dt>
                <dd className="mt-1 text-2xl font-bold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {monthJobs.length > 0 ? (
            <>
              <h3 className="mt-5 text-sm font-semibold text-ink-muted">
                {t("dashboard.jobs.recent")}
              </h3>
              <ul className="mt-2 divide-y divide-line">
                {monthJobs.slice(0, 5).map((j) => (
                  <li key={j.id}>
                    <Link
                      href={`${jobsHref}/${j.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-2 hover:bg-canvas"
                    >
                      <span className="min-w-0 truncate font-medium text-ink">
                        {farmerLabel(j, t)}
                        <span className="font-normal text-ink-muted">
                          {" "}
                          · {formatDateIN(j.workDate, locale)}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${JOB_STATUS_STYLE[j.status]}`}
                      >
                        {jobStatusLabel(j.status, t)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {openRepairs ? (
        <Link
          href={`/o/${slug}/maintenance`}
          className="rounded-[var(--radius-card)] border border-warning/40 bg-warning-tint px-5 py-4 font-semibold text-ink hover:border-brand-dark"
          data-testid="open-repairs"
        >
          {t("dashboard.maintenance.open", { count: openRepairs })} →
        </Link>
      ) : null}

      {dues ? (
        <section
          aria-labelledby="dash-dues"
          className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="dash-dues" className="font-semibold text-ink">
              {t("dashboard.dues.title")}
            </h2>
            <Link
              href={`/o/${slug}/finance/dues`}
              className="text-sm font-semibold text-brand-dark underline"
            >
              {t("dashboard.dues.view")}
            </Link>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3" data-testid="dues-stats">
            {(
              [
                ["dashboard.dues.total", dues.due],
                ["dashboard.dues.collected", dues.collected],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-[var(--radius-control)] bg-canvas p-3">
                <dt className="text-sm text-ink-muted">{t(k)}</dt>
                <dd className="mt-1 text-2xl font-bold text-ink">{formatINR(v, locale)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {fullMoney && costs ? (
        <CostCard
          t={t}
          locale={locale}
          title={t("dashboard.costs.title")}
          summary={costs.summary}
          show={costs.show}
          testId="dashboard-costs"
        />
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">{t("dashboard.org.title")}</h2>
          {error || !org ? (
            <div className="mt-3">
              <Alert tone="danger">{t("errors.unknown")}</Alert>
            </div>
          ) : (
            <dl className="mt-3 divide-y divide-line text-[15px]">
              {[
                [t("dashboard.org.webAddress"), `/o/${membership.slug}`],
                [t("dashboard.org.state"), stateLabel],
                [t("dashboard.org.district"), org.district ?? t("common.notSet")],
                [t("dashboard.org.currency"), "₹ INR"],
                [t("dashboard.org.timezone"), "IST (Asia/Kolkata)"],
                [t("dashboard.org.created"), formatDateIN(org.created_at, locale)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd className="text-right font-medium text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {upcoming.length > 0 ? (
          <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <h2 className="font-semibold text-ink">{t("dashboard.modules.title")}</h2>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {upcoming.map((m) => (
                <li key={m.id}>
                  <Link
                    href={m.href}
                    className="flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-line px-3 text-sm font-medium text-ink hover:bg-canvas"
                  >
                    <NavIcon name={m.icon} className="size-5 text-brand-dark" />
                    <span className="truncate">{m.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
