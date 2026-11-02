"use client";

import { MACHINE_STATUSES, statusLabelKey } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { machineSchema, type MachineFormValues, type MachineInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import {
  createMachineAction,
  updateMachineAction,
  type MachineResult,
} from "@/app/actions/machines";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextField } from "@/components/ui/text-field";

type Option = { value: string; label: string };

const FIELDS = [
  "name",
  "categoryId",
  "registrationNo",
  "makeModel",
  "yearOfPurchase",
  "status",
  "defaultUnitId",
  "defaultRate",
  "notes",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

interface Props {
  locale: Locale;
  orgId: string;
  slug: string;
  categories: readonly Option[];
  units: readonly Option[];
  /** Present when editing. */
  machineId?: string;
  initial?: Partial<MachineFormValues>;
}

export function MachineForm({ locale, orgId, slug, categories, units, machineId, initial }: Props) {
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MachineFormValues, unknown, MachineInput>({
    resolver: zodResolver(machineSchema),
    defaultValues: {
      name: "",
      categoryId: categories[0]?.value ?? "",
      registrationNo: "",
      makeModel: "",
      yearOfPurchase: "",
      status: "active",
      defaultUnitId: "",
      defaultRate: "",
      notes: "",
      ...initial,
    },
  });

  // Client validation runs first; the server receives the raw strings and validates again.
  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    const raw = getValues();
    try {
      const res: MachineResult = machineId
        ? await updateMachineAction(orgId, slug, machineId, raw)
        : await createMachineAction(orgId, slug, raw);
      if (res.ok) {
        router.push(`/o/${slug}/machines/${res.id}`);
        router.refresh();
        return;
      }
      for (const [f, k] of Object.entries(res.fieldErrors ?? {})) {
        if (isField(f)) setError(f, { message: k });
      }
      setFormError(res.formError);
    } catch (e) {
      if (isRedirect(e)) throw e;
      setFormError("errors.unknown");
    }
  });

  const err = (key: string | undefined) => (key ? t(key) : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}

      <TextField
        label={t("machines.field.name")}
        placeholder={t("machines.field.name.placeholder")}
        autoComplete="off"
        error={err(errors.name?.message)}
        {...register("name")}
      />
      <SelectField
        label={t("machines.field.category")}
        options={categories}
        error={err(errors.categoryId?.message)}
        {...register("categoryId")}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label={t("machines.field.unit")}
          options={units}
          emptyLabel={t("machines.field.unit.none")}
          error={err(errors.defaultUnitId?.message)}
          {...register("defaultUnitId")}
        />
        <TextField
          label={t("machines.field.rate")}
          inputMode="decimal"
          autoComplete="off"
          hint={t("machines.field.rate.hint")}
          error={err(errors.defaultRate?.message)}
          {...register("defaultRate")}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("machines.field.registration")}
          placeholder={t("machines.field.registration.placeholder")}
          autoCapitalize="characters"
          autoComplete="off"
          error={err(errors.registrationNo?.message)}
          {...register("registrationNo")}
        />
        <TextField
          label={t("machines.field.year")}
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          error={err(errors.yearOfPurchase?.message)}
          {...register("yearOfPurchase")}
        />
      </div>

      <TextField
        label={t("machines.field.makeModel")}
        autoComplete="off"
        error={err(errors.makeModel?.message)}
        {...register("makeModel")}
      />

      <SelectField
        label={t("machines.field.status")}
        options={MACHINE_STATUSES.map((s) => ({ value: s, label: t(statusLabelKey(s)) }))}
        error={err(errors.status?.message)}
        {...register("status")}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="machine-notes" className="text-sm font-semibold text-ink">
          {t("machines.field.notes")}
        </label>
        <textarea
          id="machine-notes"
          rows={3}
          aria-invalid={errors.notes ? true : undefined}
          className={`w-full rounded-[var(--radius-control)] border bg-surface px-3.5 py-3 text-base text-ink focus:border-brand-dark focus:outline-none focus-visible:outline-3 focus-visible:outline-brand ${errors.notes ? "border-danger" : "border-line-strong"}`}
          {...register("notes")}
        />
        {errors.notes?.message ? (
          <p className="text-sm font-medium text-danger">{t(errors.notes.message)}</p>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={machineId ? `/o/${slug}/machines/${machineId}` : `/o/${slug}/machines`}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("machines.saving")}>
          {t("machines.save")}
        </Button>
      </div>
    </form>
  );
}
