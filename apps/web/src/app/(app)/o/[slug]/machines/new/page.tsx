import type { Metadata } from "next";
import Link from "next/link";
import { MachineForm } from "@/components/machines/machine-form";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { categoryLabel, selectableItems, unitLabel } from "@/lib/machines-view";
import { listCatalog, machinesContext, safe } from "../data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("machines.new.title") };
}

export default async function NewMachinePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership, supabase } = await machinesContext(slug, "manage");
  const { locale, t } = await getTranslator();
  const catalog = await safe(listCatalog(supabase, membership.organizationId));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/machines`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("machines.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("machines.new.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {catalog === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <MachineForm
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            categories={selectableItems(catalog.categories, null, (c) => categoryLabel(c, t))}
            units={selectableItems(catalog.units, null, (u) => unitLabel(u, t))}
          />
        )}
      </section>
    </div>
  );
}
