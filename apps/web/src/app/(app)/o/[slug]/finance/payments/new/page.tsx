import { getJob } from "@agrifleet/db";
import { formatDateIN, formatINR, todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { PaymentForm } from "@/components/costs/payment-form";
import { Alert } from "@/components/ui/alert";
import { loadDues } from "@/lib/dues-view";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";
import { listCustomers } from "@agrifleet/db";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("payments.new.title") };
}

export default async function NewPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ customer?: string; job?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase } = await orgPage(slug, "finance:manage");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const [dues, customers, job] = await Promise.all([
    safe(loadDues(supabase, orgId)),
    safe(listCustomers(supabase, orgId, { limit: 5000 })),
    isUuid(sp.job) ? safe(getJob(supabase, orgId, sp.job)) : Promise.resolve(null),
  ]);
  const dueOf = (customerId: string) =>
    dues?.find((d) => d.customerId === customerId)?.balancePaise ?? 0;
  const customerId = isUuid(sp.customer) ? sp.customer : (job?.customerId ?? undefined);
  const returnTo = job
    ? `/o/${slug}/jobs/${job.id}`
    : customerId
      ? `/o/${slug}/customers/${customerId}`
      : `/o/${slug}/finance/payments`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link href={returnTo} className="text-sm font-semibold text-brand-dark underline">
          ← {t("common.cancel")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("payments.new.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {customers === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <PaymentForm
            locale={locale}
            orgId={orgId}
            slug={slug}
            today={todayIST()}
            returnTo={returnTo}
            customers={customers.map((c) => ({
              value: c.id,
              label: c.village ? `${c.name} (${c.village})` : c.name,
              duePaise: dueOf(c.id),
            }))}
            {...(customerId ? { customerId } : {})}
            {...(job
              ? {
                  job: {
                    id: job.id,
                    label: `${job.farmerName ?? "—"} · ${formatDateIN(job.workDate, locale)}${job.amountPaise !== null ? ` · ${formatINR(job.amountPaise, locale)}` : ""}`,
                    duePaise: job.customerId
                      ? dueOf(job.customerId)
                      : (dues?.find((d) => d.jobId === job.id)?.balancePaise ?? job.amountPaise),
                  },
                }
              : {})}
          />
        )}
      </section>
    </div>
  );
}
