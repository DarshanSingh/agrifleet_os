import { listExpenseCategories } from "@agrifleet/db";
import type { Metadata } from "next";
import Link from "next/link";
import { CatalogEditor } from "@/components/machines/catalog-editor";
import { Alert } from "@/components/ui/alert";
import { expenseCategoryLabel } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("expenses.categories.title") };
}

export default async function ExpenseCategoriesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { membership, supabase } = await orgPage(slug, "finance:manage");
  const { locale, t } = await getTranslator();
  const categories = await safe(listExpenseCategories(supabase, membership.organizationId));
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
          {t("expenses.categories.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("expenses.categories.subtitle")}</p>
      </div>
      {categories === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : (
        <CatalogEditor
          locale={locale}
          orgId={membership.organizationId}
          slug={slug}
          kind="expense"
          title={t("expenses.categories.title")}
          newLabel={t("expenses.categories.new")}
          items={categories.map((c) => ({
            id: c.id,
            label: expenseCategoryLabel(c, t),
            active: c.active,
          }))}
        />
      )}
    </div>
  );
}
