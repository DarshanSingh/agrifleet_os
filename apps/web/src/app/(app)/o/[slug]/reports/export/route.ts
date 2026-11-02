import {
  listCustomers,
  listExpenseCategories,
  listExpenses,
  listFuel,
  listJobs,
  listMachines,
  listMaintenance,
  listMembers,
  listMyMemberships,
  listPayments,
  listCatalog,
} from "@agrifleet/db";
import {
  hasPermission,
  jobStatusLabelKey,
  maintenanceKindLabelKey,
  maintenanceStatusLabelKey,
  paiseToRupeesCsv,
  paymentModeLabelKey,
  todayIST,
  toCsv,
  type Permission,
} from "@agrifleet/domain";
import { expenseCategoryLabel, listFilters } from "@/lib/costs-view";
import { loadDues } from "@/lib/dues-view";
import { getTranslator } from "@/lib/i18n-server";
import { unitLabel } from "@/lib/machines-view";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * CSV downloads for the reports page. Same checks as the pages: signed in,
 * member of this business, permission for the data type; RLS still applies.
 * Phone numbers are left out of exports. Nothing here is cached or logged.
 */

const TYPES = ["jobs", "fuel", "maintenance", "expenses", "payments", "dues"] as const;
type ExportType = (typeof TYPES)[number];

const NEEDS: Record<ExportType, readonly Permission[]> = {
  jobs: ["reports:operations", "reports:financial"],
  fuel: ["fuel:view"],
  maintenance: ["maintenance:view"],
  expenses: ["finance:view"],
  payments: ["finance:view"],
  dues: ["finance:view"],
};

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  if (!type || !(TYPES as readonly string[]).includes(type)) return notFound();
  const kind = type as ExportType;

  const supabase = await createSupabaseServerClient();
  if (!(await getCurrentUser(supabase))) return new Response("Unauthorized", { status: 401 });
  const membership = (await listMyMemberships(supabase).catch(() => [])).find(
    (m) => m.slug === slug,
  );
  if (!membership) return notFound();
  const can = (p: Permission) => hasPermission(membership.role, p);
  if (!NEEDS[kind].some(can)) return notFound();

  const { t } = await getTranslator();
  const f = listFilters({ period: url.searchParams.get("period") ?? "thisMonth" });
  const range = {
    ...(f.from ? { from: f.from } : {}),
    ...(f.to ? { to: f.to } : {}),
    limit: 10000,
  };
  const orgId = membership.organizationId;
  const rupees = paiseToRupeesCsv;

  let rows: (string | number | null)[][];
  try {
    const machines = await listMachines(supabase, orgId, { includeRetired: true });
    const machineName = (id: string | null) =>
      id ? (machines.find((m) => m.id === id)?.name ?? "") : "";

    switch (kind) {
      case "jobs": {
        const money = can("reports:financial") || can("jobs:manage");
        const [jobs, catalog, members] = await Promise.all([
          listJobs(supabase, orgId, range),
          listCatalog(supabase, orgId),
          listMembers(supabase, orgId).catch(() => []),
        ]);
        rows = [
          [
            t("jobs.field.date"),
            t("jobs.field.status"),
            t("jobs.field.farmer"),
            t("customers.field.village"),
            t("jobs.field.machine"),
            t("jobs.field.operator"),
            t("jobs.field.quantity"),
            t("jobs.field.unit"),
            t("jobs.field.bales"),
            ...(money ? [t("jobs.rate"), t("jobs.amount")] : []),
          ],
          ...jobs.map((j) => [
            j.workDate,
            t(jobStatusLabelKey(j.status)),
            j.farmerName,
            j.village,
            machineName(j.machineId),
            members.find((m) => m.userId === j.operatorId)?.fullName ?? "",
            j.quantity,
            unitLabel(
              catalog.units.find((u) => u.id === j.unitId),
              t,
            ),
            j.baleCount,
            ...(money ? [rupees(j.ratePaise), rupees(j.amountPaise)] : []),
          ]),
        ];
        break;
      }
      case "fuel": {
        const fuel = await listFuel(supabase, orgId, range);
        rows = [
          [
            t("fuel.field.date"),
            t("fuel.field.machine"),
            t("fuel.field.litres"),
            t("jobs.amount"),
            t("fuel.field.meter"),
            t("fuel.field.station"),
          ],
          ...fuel.map((x) => [
            x.filledOn,
            machineName(x.machineId),
            x.litres,
            rupees(x.amountPaise),
            x.meterReading,
            x.station,
          ]),
        ];
        break;
      }
      case "maintenance": {
        const recs = await listMaintenance(supabase, orgId, range);
        rows = [
          [
            t("maintenance.field.reportedOn"),
            t("maintenance.field.machine"),
            t("maintenance.field.kind"),
            t("maintenance.field.status"),
            t("maintenance.field.description"),
            t("maintenance.field.cost"),
            t("maintenance.field.vendor"),
            t("maintenance.field.fixedOn"),
          ],
          ...recs.map((r) => [
            r.reportedOn,
            machineName(r.machineId),
            t(maintenanceKindLabelKey(r.kind)),
            t(maintenanceStatusLabelKey(r.status)),
            r.description,
            rupees(r.costPaise),
            r.vendor,
            r.fixedOn,
          ]),
        ];
        break;
      }
      case "expenses": {
        const [exp, heads] = await Promise.all([
          listExpenses(supabase, orgId, range),
          listExpenseCategories(supabase, orgId),
        ]);
        rows = [
          [
            t("expenses.field.date"),
            t("expenses.field.category"),
            t("expenses.field.amount"),
            t("expenses.field.machine"),
            t("expenses.field.paidTo"),
            t("expenses.field.mode"),
            t("expenses.field.notes"),
          ],
          ...exp.map((e) => [
            e.spentOn,
            expenseCategoryLabel(
              heads.find((h) => h.id === e.categoryId),
              t,
            ),
            rupees(e.amountPaise),
            machineName(e.machineId),
            e.paidTo,
            e.paymentMode ? t(paymentModeLabelKey(e.paymentMode)) : "",
            e.notes,
          ]),
        ];
        break;
      }
      case "payments": {
        const [pays, customers] = await Promise.all([
          listPayments(supabase, orgId, range),
          listCustomers(supabase, orgId, { includeInactive: true, limit: 10000 }),
        ]);
        rows = [
          [
            t("payments.field.date"),
            t("payments.field.customer"),
            t("payments.field.amount"),
            t("payments.field.mode"),
            t("payments.field.reference"),
            t("payments.field.notes"),
          ],
          ...pays.map((p) => [
            p.receivedOn,
            customers.find((c) => c.id === p.customerId)?.name ?? "",
            rupees(p.amountPaise),
            p.mode ? t(paymentModeLabelKey(p.mode)) : "",
            p.reference,
            p.notes,
          ]),
        ];
        break;
      }
      case "dues": {
        const dues = await loadDues(supabase, orgId);
        rows = [
          [
            t("payments.field.customer"),
            t("customers.field.village"),
            t("dues.billed"),
            t("dues.paid"),
            t("dues.balance"),
          ],
          ...dues.map((d) => [
            d.name,
            d.village,
            rupees(d.billedPaise),
            rupees(d.paidPaise),
            rupees(d.balancePaise),
          ]),
        ];
        break;
      }
    }
  } catch {
    console.error(JSON.stringify({ level: "error", where: "reportExport", type: kind }));
    return new Response("Could not build the file. Try again.", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const name = `agrifleet-${kind}-${f.period}-${todayIST()}.csv`;
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
