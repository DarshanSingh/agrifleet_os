import { getCustomer } from "@agrifleet/db";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerForm } from "@/components/customers/customer-form";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("customers.edit.title") };
}

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase } = await orgPage(slug, "customers:manage");
  const { locale, t } = await getTranslator();
  const c = await getCustomer(supabase, membership.organizationId, id);
  if (!c) notFound();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/customers/${c.id}`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {c.name}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("customers.edit.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <CustomerForm
          locale={locale}
          orgId={membership.organizationId}
          slug={slug}
          customerId={c.id}
          initial={{
            name: c.name,
            phone: c.phone ? c.phone.replace(/^\+91/, "") : "",
            village: c.village ?? "",
            notes: c.notes ?? "",
          }}
        />
      </section>
    </div>
  );
}
