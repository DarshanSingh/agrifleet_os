import {
  getJob,
  listCatalog,
  listMachines,
  listMembers,
  listPayments,
  type Member,
} from "@agrifleet/db";
import { formatDateIN, formatIndianPhone, formatINR, formatQuantity } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JobActions } from "@/components/jobs/job-actions";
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
import { isUuid, unitLabel } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("jobs.details") };
}

const time = (iso: string, locale: "en" | "hi") =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

export default async function JobPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase, userId, can } = await orgPage(slug, "jobs:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const job = await getJob(supabase, orgId, id);
  if (!job) notFound();

  const [machines, catalog, members] = await Promise.all([
    safe(listMachines(supabase, orgId, { includeRetired: true })),
    safe(listCatalog(supabase, orgId)),
    safe(listMembers(supabase, orgId)).then((m): readonly Member[] | null => m),
  ]);
  const isManager = can("jobs:manage");
  const payments = can("finance:view")
    ? await safe(listPayments(supabase, orgId, { jobId: job.id }))
    : null;
  const paidForJob = (payments ?? []).reduce((a, p) => a + p.amountPaise, 0);
  const showMoney = isManager || can("finance:view");
  const mayAct = isManager || (can("jobs:create") && job.operatorId === userId);
  const unit = catalog?.units.find((u) => u.id === job.unitId);

  const rows: [string, React.ReactNode][] = [
    [t("jobs.field.date"), formatDateIN(job.workDate, locale)],
    [t("jobs.field.machine"), machines ? machineName(job.machineId, machines, t) : "—"],
    [t("jobs.field.operator"), operatorName(job.operatorId, members, t)],
    [t("jobs.field.quantity"), catalog ? (quantityLabel(job, catalog.units, t) ?? "—") : "—"],
    ...(job.baleCount !== null
      ? ([[t("jobs.field.bales"), String(job.baleCount)]] as [string, string][])
      : []),
    ...(showMoney
      ? ([
          [
            t("jobs.rate"),
            job.ratePaise !== null
              ? `${formatINR(job.ratePaise, locale)} / ${unitLabel(unit, t)}`
              : t("machines.rate.none"),
          ],
          [t("jobs.amount"), job.amountPaise !== null ? formatINR(job.amountPaise, locale) : "—"],
        ] as [string, string][])
      : []),
    ...(job.village ? ([[t("jobs.field.village"), job.village]] as [string, string][]) : []),
    ...(job.farmerPhone
      ? ([
          [
            t("jobs.field.farmerPhone"),
            <a key="tel" href={`tel:${job.farmerPhone}`} className="underline">
              {formatIndianPhone(job.farmerPhone)}
            </a>,
          ],
        ] as [string, React.ReactNode][])
      : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link href={`/o/${slug}/jobs`} className="text-sm font-semibold text-brand-dark underline">
          ← {t("jobs.back")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {job.customerId && can("customers:view") ? (
                <Link href={`/o/${slug}/customers/${job.customerId}`} className="hover:underline">
                  {farmerLabel(job, t)}
                </Link>
              ) : (
                farmerLabel(job, t)
              )}
            </h1>
            <span
              className={`mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${JOB_STATUS_STYLE[job.status]}`}
              data-testid="job-status"
            >
              {jobStatusLabel(job.status, t)}
            </span>
          </div>
          {isManager ? (
            <Link
              href={`/o/${slug}/jobs/${job.id}/edit`}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-5 font-semibold text-ink hover:bg-canvas"
            >
              {t("jobs.edit")}
            </Link>
          ) : null}
        </div>
      </div>

      {mayAct ? (
        <JobActions
          locale={locale}
          orgId={orgId}
          slug={slug}
          jobId={job.id}
          status={job.status}
          isManager={isManager}
          initialQuantity={job.quantity !== null ? formatQuantity(job.quantity) : ""}
        />
      ) : null}

      {machines === null || catalog === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : null}

      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="font-semibold text-ink">{t("jobs.details")}</h2>
        <dl className="mt-3 divide-y divide-line text-[15px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {job.notes ? (
          <p className="mt-3 whitespace-pre-line border-t border-line pt-3 text-ink">{job.notes}</p>
        ) : null}
        <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-3 text-sm text-ink-muted">
          {job.startedAt ? (
            <li>{t("jobs.started", { time: time(job.startedAt, locale) })}</li>
          ) : null}
          {job.completedAt ? (
            <li>{t("jobs.completed", { time: time(job.completedAt, locale) })}</li>
          ) : null}
          {job.clientCreatedAt ? (
            <li>{t("jobs.offlineEntry", { time: time(job.clientCreatedAt, locale) })}</li>
          ) : null}
        </ul>
      </section>

      {payments !== null && job.status === "done" ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <div>
            <h2 className="font-semibold text-ink">{t("jobs.payments.title")}</h2>
            <p className="text-ink-muted" data-testid="job-paid">
              {t("jobs.payments.paid", { amount: formatINR(paidForJob, locale) })}
              {job.amountPaise !== null && !job.customerId
                ? ` · ${t("jobs.payments.balance", { amount: formatINR(job.amountPaise - paidForJob, locale) })}`
                : ""}
            </p>
          </div>
          {can("finance:manage") ? (
            <Link
              href={`/o/${slug}/finance/payments/new?job=${job.id}`}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
            >
              {t("payments.add")}
            </Link>
          ) : null}
        </section>
      ) : null}

      {!isManager && mayAct ? <p className="text-sm text-ink-muted">{t("jobs.readOnly")}</p> : null}
    </div>
  );
}
