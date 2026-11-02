import { listMachines, type Machine } from "@agrifleet/db";
import { formatDateIN, formatLongDateIN, hasPermission, ROLE_LABEL_KEYS } from "@agrifleet/domain";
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
      </div>
    </div>
  );
}
