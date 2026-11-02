import { listExpenseCategories, listMachines } from "@agrifleet/db";
import { todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { ExpenseForm } from "@/components/costs/expense-form";
import { Alert } from "@/components/ui/alert";
import { expenseCategoryLabel, machineOptions } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("expenses.new.title") };
}

export default async function NewExpensePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ machine?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase } = await orgPage(slug, "finance:manage");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const [categories, machines] = await Promise.all([
    safe(listExpenseCategories(supabase, orgId)),
    safe(listMachines(supabase, orgId)),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/finance`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("expenses.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("expenses.new.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {categories === null || machines === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <ExpenseForm
            locale={locale}
            orgId={orgId}
            slug={slug}
            categories={categories
              .filter((c) => c.active)
              .map((c) => ({ value: c.id, label: expenseCategoryLabel(c, t) }))}
            machines={machineOptions(machines)}
            today={todayIST()}
            {...(isUuid(sp.machine) ? { machineId: sp.machine } : {})}
          />
        )}
      </section>
    </div>
  );
}
