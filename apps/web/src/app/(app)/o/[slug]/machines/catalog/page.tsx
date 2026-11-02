import type { Metadata } from "next";
import Link from "next/link";
import { CatalogEditor } from "@/components/machines/catalog-editor";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { categoryLabel, unitLabel } from "@/lib/machines-view";
import { listCatalog, machinesContext, safe } from "../data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("machines.catalog.title") };
}

export default async function CatalogPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership, supabase } = await machinesContext(slug, "manage");
  const { locale, t } = await getTranslator();
  const catalog = await safe(listCatalog(supabase, membership.organizationId));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/machines`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("machines.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("machines.catalog.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("machines.catalog.subtitle")}</p>
      </div>
      {catalog === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <CatalogEditor
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            kind="category"
            title={t("machines.catalog.categories")}
            newLabel={t("machines.catalog.newCategory")}
            items={catalog.categories.map((c) => ({
              id: c.id,
              label: categoryLabel(c, t),
              active: c.active,
            }))}
          />
          <CatalogEditor
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            kind="unit"
            title={t("machines.catalog.units")}
            newLabel={t("machines.catalog.newUnit")}
            items={catalog.units.map((u) => ({
              id: u.id,
              label: unitLabel(u, t),
              active: u.active,
            }))}
          />
        </div>
      )}
    </div>
  );
}
