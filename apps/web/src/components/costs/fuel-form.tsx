"use client";

import { formatINR, parseDecimal, pricePerLitrePaise, rupeesToPaise } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { fuelSchema, type FuelFormValues, type FuelInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { createFuelAction, type CostResult } from "@/app/actions/costs";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

type Option = { value: string; label: string };
const FIELDS = [
  "machineId",
  "operatorId",
  "filledOn",
  "litres",
  "amount",
  "meterReading",
  "station",
  "notes",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function FuelForm(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  machines: readonly Option[];
  operators?: readonly Option[];
  today: string;
  machineId?: string;
}) {
  const { locale, orgId, slug, machines, operators, today } = props;
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FuelFormValues, unknown, FuelInput>({
    resolver: zodResolver(fuelSchema),
    defaultValues: {
      machineId: props.machineId ?? machines[0]?.value ?? "",
      operatorId: "",
      filledOn: today,
      litres: "",
      amount: "",
      meterReading: "",
      station: "",
      notes: "",
    },
  });
  const [litres, amount] = useWatch({ control, name: ["litres", "amount"] });
  const l = litres ? parseDecimal(litres, { decimals: 2, max: 5000, positive: true }) : null;
  const a = amount ? rupeesToPaise(amount) : null;
  const perLitre = l !== null ? pricePerLitrePaise(a, l) : null;

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    try {
      const res: CostResult = await createFuelAction(orgId, slug, getValues());
      if (res.ok) {
        router.push(`/o/${slug}/fuel`);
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
          label={t("fuel.field.machine")}
          options={machines}
          error={err(errors.machineId?.message)}
          {...register("machineId")}
        />
        <TextField
          label={t("fuel.field.date")}
          type="date"
          error={err(errors.filledOn?.message)}
          {...register("filledOn")}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("fuel.field.litres")}
          inputMode="decimal"
          autoComplete="off"
          error={err(errors.litres?.message)}
          {...register("litres")}
        />
        <TextField
          label={t("fuel.field.amount")}
          inputMode="decimal"
          autoComplete="off"
          hint={
            perLitre !== null
              ? t("fuel.perLitre", { rate: formatINR(perLitre, locale) })
              : t("fuel.field.amount.hint")
          }
          error={err(errors.amount?.message)}
          {...register("amount")}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("fuel.field.meter")}
          inputMode="decimal"
          autoComplete="off"
          error={err(errors.meterReading?.message)}
          {...register("meterReading")}
        />
        <TextField
          label={t("fuel.field.station")}
          autoComplete="off"
          error={err(errors.station?.message)}
          {...register("station")}
        />
      </div>
      {operators ? (
        <SelectField
          label={t("fuel.field.operator")}
          options={operators}
          emptyLabel={t("fuel.field.operator.none")}
          error={err(errors.operatorId?.message)}
          {...register("operatorId")}
        />
      ) : null}
      <TextArea
        label={t("fuel.field.notes")}
        error={err(errors.notes?.message)}
        {...register("notes")}
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={`/o/${slug}/fuel`}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("fuel.saving")}>
          {t("fuel.save")}
        </Button>
      </div>
    </form>
  );
}
