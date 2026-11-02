"use client";

import {
  formatINR,
  JOB_STATUSES,
  jobAmountPaise,
  jobStatusLabelKey,
  parseQuantityThousandths,
  rupeesToPaise,
} from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { jobSchema, type JobFormValues, type JobInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { createJobAction, updateJobAction, type JobResult } from "@/app/actions/jobs";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

type Option = { value: string; label: string };
export interface MachineOption {
  id: string;
  name: string;
  defaultUnitId: string | null;
  defaultRatePaise: number | null;
}

const FIELDS = [
  "customerId",
  "farmerName",
  "farmerPhone",
  "village",
  "machineId",
  "operatorId",
  "unitId",
  "quantity",
  "rate",
  "baleCount",
  "status",
  "workDate",
  "notes",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

interface Props {
  locale: Locale;
  orgId: string;
  slug: string;
  /** Operators log their own work: no customer list, no operator, no rate. */
  mode: "manager" | "operator";
  machines: readonly MachineOption[];
  units: readonly Option[];
  customers?: readonly Option[];
  operators?: readonly Option[];
  jobId?: string;
  initial?: Partial<JobFormValues>;
  today: string;
}

export function JobForm({
  locale,
  orgId,
  slug,
  mode,
  machines,
  units,
  customers = [],
  operators = [],
  jobId,
  initial,
  today,
}: Props) {
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const manager = mode === "manager";

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<JobFormValues, unknown, JobInput>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      customerId: "",
      farmerName: "",
      farmerPhone: "",
      village: "",
      machineId: machines[0]?.id ?? "",
      operatorId: "",
      unitId:
        initial?.unitId ??
        machines.find((m) => m.id === (initial?.machineId ?? machines[0]?.id))?.defaultUnitId ??
        "",
      quantity: "",
      rate: "",
      baleCount: "",
      status: manager ? "booked" : "done",
      workDate: today,
      notes: "",
      ...initial,
    },
  });

  const [customerId, machineId, unitId, quantity, rate, status] = useWatch({
    control,
    name: ["customerId", "machineId", "unitId", "quantity", "rate", "status"],
  });
  const machine = machines.find((m) => m.id === machineId);
  const machineRate =
    machine && machine.defaultRatePaise !== null && machine.defaultUnitId === unitId
      ? machine.defaultRatePaise
      : null;
  const typedRate = rate ? rupeesToPaise(rate) : null;
  const effectiveRate = typedRate ?? machineRate;
  const q = quantity ? parseQuantityThousandths(quantity) : null;
  const amount = q !== null && effectiveRate !== null ? jobAmountPaise(q, effectiveRate) : null;

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    const raw = getValues();
    try {
      const res: JobResult = jobId
        ? await updateJobAction(orgId, slug, jobId, raw)
        : await createJobAction(orgId, slug, raw);
      if (res.ok) {
        router.push(`/o/${slug}/jobs/${res.id}`);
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
  const statuses = manager
    ? JOB_STATUSES.filter((s) => jobId || s !== "cancelled")
    : (["in_progress", "done"] as const);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("jobs.field.date")}
          type="date"
          error={err(errors.workDate?.message)}
          {...register("workDate")}
        />
        <SelectField
          label={t("jobs.field.status")}
          options={statuses.map((s) => ({ value: s, label: t(jobStatusLabelKey(s)) }))}
          error={err(errors.status?.message)}
          {...register("status")}
        />
      </div>

      {manager ? (
        <div className="flex flex-col gap-2">
          <SelectField
            label={t("jobs.field.customer")}
            options={customers}
            emptyLabel={t("jobs.field.customer.none")}
            error={err(errors.customerId?.message)}
            {...register("customerId")}
          />
          <Link
            href={`/o/${slug}/customers/new?returnTo=${encodeURIComponent(jobId ? `/o/${slug}/jobs/${jobId}/edit` : `/o/${slug}/jobs/new`)}`}
            className="self-start text-sm font-semibold text-brand-dark underline"
          >
            + {t("customers.add")}
          </Link>
        </div>
      ) : null}

      {!customerId ? (
        <fieldset className="flex flex-col gap-5 rounded-[var(--radius-control)] border border-line p-4">
          <TextField
            label={t("jobs.field.farmer")}
            autoComplete="off"
            error={err(errors.farmerName?.message)}
            {...register("farmerName")}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label={t("jobs.field.farmerPhone")}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              error={err(errors.farmerPhone?.message)}
              {...register("farmerPhone")}
            />
            <TextField
              label={t("jobs.field.village")}
              autoComplete="off"
              error={err(errors.village?.message)}
              {...register("village")}
            />
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label={t("jobs.field.machine")}
          options={machines.map((m) => ({ value: m.id, label: m.name }))}
          error={err(errors.machineId?.message)}
          {...register("machineId", {
            onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
              const m = machines.find((x) => x.id === e.target.value);
              if (m?.defaultUnitId) setValue("unitId", m.defaultUnitId);
            },
          })}
        />
        {manager ? (
          <SelectField
            label={t("jobs.field.operator")}
            options={operators}
            emptyLabel={t("jobs.field.operator.none")}
            error={err(errors.operatorId?.message)}
            {...register("operatorId")}
          />
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField
          label={t("jobs.field.unit")}
          options={units}
          emptyLabel={t("jobs.field.unit.machineDefault")}
          error={err(errors.unitId?.message)}
          {...register("unitId")}
        />
        <TextField
          label={t("jobs.field.quantity")}
          inputMode="decimal"
          autoComplete="off"
          hint={status === "done" ? t("jobs.field.quantity.hint") : undefined}
          error={err(errors.quantity?.message)}
          {...register("quantity")}
        />
        <TextField
          label={t("jobs.field.bales")}
          inputMode="numeric"
          autoComplete="off"
          error={err(errors.baleCount?.message)}
          {...register("baleCount")}
        />
      </div>

      {manager ? (
        <TextField
          label={t("jobs.field.rate")}
          inputMode="decimal"
          autoComplete="off"
          placeholder={machineRate !== null ? String(machineRate / 100) : undefined}
          hint={
            machineRate !== null
              ? t("jobs.field.rate.default", { rate: formatINR(machineRate, locale) })
              : t("jobs.field.rate.hint")
          }
          error={err(errors.rate?.message)}
          {...register("rate")}
        />
      ) : machineRate !== null ? (
        <p className="text-sm text-ink-muted">
          {t("jobs.field.rate.default", { rate: formatINR(machineRate, locale) })}
        </p>
      ) : null}

      <p
        className="rounded-[var(--radius-control)] bg-canvas px-4 py-3 text-lg font-semibold text-ink"
        aria-live="polite"
        data-testid="amount-preview"
      >
        {amount !== null
          ? t("jobs.amount.preview", { amount: formatINR(amount, locale) })
          : t("jobs.amount.pending")}
      </p>

      <TextArea
        label={t("jobs.field.notes")}
        error={err(errors.notes?.message)}
        {...register("notes")}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={jobId ? `/o/${slug}/jobs/${jobId}` : `/o/${slug}/jobs`}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("jobs.saving")}>
          {t("jobs.save")}
        </Button>
      </div>
    </form>
  );
}
