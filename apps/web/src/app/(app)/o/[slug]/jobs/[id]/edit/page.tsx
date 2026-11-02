import { getJob } from "@agrifleet/db";
import { formatQuantity, paiseToRupeesInput, todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JobForm } from "@/components/jobs/job-form";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";
import { jobFormData } from "../../form-data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("jobs.edit.title") };
}

export default async function EditJobPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ customer?: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const sp = await searchParams;
  const { membership, supabase } = await orgPage(slug, "jobs:manage");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const job = await getJob(supabase, orgId, id);
  if (!job) notFound();
  const data = await safe(
    jobFormData(supabase, orgId, true, t, {
      machineId: job.machineId,
      unitId: job.unitId,
      customerId: job.customerId,
    }),
  );
  const customerId = isUuid(sp.customer) ? sp.customer : (job.customerId ?? "");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/jobs/${job.id}`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {job.farmerName ?? t("jobs.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{t("jobs.edit.title")}</h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {data === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <JobForm
            locale={locale}
            orgId={orgId}
            slug={slug}
            mode="manager"
            jobId={job.id}
            machines={data.machines}
            units={data.units}
            customers={data.customers}
            operators={data.operators}
            today={todayIST()}
            initial={{
              customerId,
              farmerName: job.customerId ? "" : (job.farmerName ?? ""),
              farmerPhone: job.customerId ? "" : (job.farmerPhone?.replace(/^\+91/, "") ?? ""),
              village: job.customerId ? "" : (job.village ?? ""),
              machineId: job.machineId,
              operatorId: job.operatorId ?? "",
              unitId: job.unitId,
              quantity: job.quantity !== null ? formatQuantity(job.quantity) : "",
              rate: job.ratePaise !== null ? paiseToRupeesInput(job.ratePaise) : "",
              baleCount: job.baleCount !== null ? String(job.baleCount) : "",
              status: job.status,
              workDate: job.workDate,
              notes: job.notes ?? "",
            }}
          />
        )}
      </section>
    </div>
  );
}
