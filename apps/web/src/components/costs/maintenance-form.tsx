"use client";

import {
  MAINTENANCE_KINDS,
  MAINTENANCE_STATUSES,
  maintenanceKindLabelKey,
  maintenanceStatusLabelKey,
} from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import {
  maintenanceSchema,
  type MaintenanceFormValues,
  type MaintenanceInput,
} from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  createMaintenanceAction,
  updateMaintenanceAction,
  type CostResult,
} from "@/app/actions/costs";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

type Option = { value: string; label: string };
const FIELDS = [
  "machineId",
  "kind",
  "status",
  "reportedOn",
  "fixedOn",
  "description",
  "cost",
  "vendor",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

/** Managers record anything; operators only report a breakdown (machine, date, what's wrong). */
export function MaintenanceForm(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  mode: "manager" | "operator";
  machines: readonly Option[];
  today: string;
  recordId?: string;
  initial?: Partial<MaintenanceFormValues>;
}) {
  const { locale, orgId, slug, mode, machines, today, recordId } = props;
  const t = translator(locale);
  const router = useRouter();
  const manager = mode === "manager";
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<MaintenanceFormValues, unknown, MaintenanceInput>({
    resolver: zodResolver(maintenanceSchema),
    defaultValues: {
      machineId: machines[0]?.value ?? "",
      kind: "breakdown",
      status: "open",
      reportedOn: today,
      fixedOn: "",
      description: "",
      cost: "",
      vendor: "",
      ...props.initial,
    },
  });
  const status = useWatch({ control, name: "status" });

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    try {
      const raw = getValues();
      const res: CostResult = recordId
        ? await updateMaintenanceAction(orgId, slug, recordId, raw)
        : await createMaintenanceAction(orgId, slug, raw);
      if (res.ok) {
        router.push(`/o/${slug}/maintenance/${res.id}`);
        router.refresh();
        return;
      }
      for (const [f, k] of Object.entries(res.fieldErrors ?? {}))
        if (isField(f)) setError(f, { message: k });
      setFormError(res.formError);
    } catch (e) {
      if (isRedirect(e)) throw e;
      setFormError("errors.unknown");
    }
  });
  const err = (k: string | undefined) => (k ? t(k) : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label={t("maintenance.field.machine")}
          options={machines}
          error={err(errors.machineId?.message)}
          {...register("machineId")}
        />
        <TextField
          label={t("maintenance.field.reportedOn")}
          type="date"
          error={err(errors.reportedOn?.message)}
          {...register("reportedOn")}
        />
      </div>
      {manager ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label={t("maintenance.field.kind")}
            options={MAINTENANCE_KINDS.map((k) => ({
              value: k,
              label: t(maintenanceKindLabelKey(k)),
            }))}
            error={err(errors.kind?.message)}
            {...register("kind")}
          />
          <SelectField
            label={t("maintenance.field.status")}
            options={MAINTENANCE_STATUSES.map((s) => ({
              value: s,
              label: t(maintenanceStatusLabelKey(s)),
            }))}
            error={err(errors.status?.message)}
            {...register("status")}
          />
        </div>
      ) : null}
      <TextArea
        label={t("maintenance.field.description")}
        error={err(errors.description?.message)}
        {...register("description")}
      />
      {manager ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label={t("maintenance.field.cost")}
              inputMode="decimal"
              autoComplete="off"
              error={err(errors.cost?.message)}
              {...register("cost")}
            />
            <TextField
              label={t("maintenance.field.vendor")}
              autoComplete="off"
              error={err(errors.vendor?.message)}
              {...register("vendor")}
            />
          </div>
          {status === "fixed" ? (
            <TextField
              label={t("maintenance.field.fixedOn")}
              type="date"
              error={err(errors.fixedOn?.message)}
              {...register("fixedOn")}
            />
          ) : null}
        </>
      ) : (
        <p className="text-sm text-ink-muted">{t("maintenance.machineInRepair")}</p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={recordId ? `/o/${slug}/maintenance/${recordId}` : `/o/${slug}/maintenance`}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("maintenance.saving")}>
          {manager ? t("maintenance.save") : t("maintenance.report")}
        </Button>
      </div>
    </form>
  );
}
