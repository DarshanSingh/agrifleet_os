import { getMachine } from "@agrifleet/db";
import { paiseToRupeesInput } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MachineForm } from "@/components/machines/machine-form";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { categoryLabel, isUuid, selectableItems, unitLabel } from "@/lib/machines-view";
import { listCatalog, machinesContext, safe } from "../../data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("machines.edit.title") };
}

export default async function EditMachinePage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase } = await machinesContext(slug, "manage");
  const { locale, t } = await getTranslator();
  const [machine, catalog] = await Promise.all([
    getMachine(supabase, membership.organizationId, id),
    safe(listCatalog(supabase, membership.organizationId)),
  ]);
  if (!machine) notFound();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/machines/${machine.id}`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {machine.name}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("machines.edit.title")}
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
            machineId={machine.id}
            categories={selectableItems(catalog.categories, machine.categoryId, (c) =>
              categoryLabel(c, t),
            )}
            units={selectableItems(catalog.units, machine.defaultUnitId, (u) => unitLabel(u, t))}
            initial={{
              name: machine.name,
              categoryId: machine.categoryId,
              registrationNo: machine.registrationNo ?? "",
              makeModel: machine.makeModel ?? "",
              yearOfPurchase: machine.yearOfPurchase ? String(machine.yearOfPurchase) : "",
              status: machine.status,
              defaultUnitId: machine.defaultUnitId ?? "",
              defaultRate:
                machine.defaultRatePaise === null
                  ? ""
                  : paiseToRupeesInput(machine.defaultRatePaise),
              notes: machine.notes ?? "",
            }}
          />
        )}
      </section>
    </div>
  );
}
