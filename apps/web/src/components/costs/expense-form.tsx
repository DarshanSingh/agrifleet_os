"use client";

import { PAYMENT_MODES, paymentModeLabelKey } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { expenseSchema, type ExpenseFormValues, type ExpenseInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createExpenseAction, type CostResult } from "@/app/actions/costs";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

type Option = { value: string; label: string };
const FIELDS = [
  "categoryId",
  "machineId",
  "spentOn",
  "amount",
  "paidTo",
  "paymentMode",
  "notes",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function ExpenseForm(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  categories: readonly Option[];
  machines: readonly Option[];
  today: string;
  machineId?: string;
}) {
  const { locale, orgId, slug, categories, machines, today } = props;
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues, unknown, ExpenseInput>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      categoryId: categories[0]?.value ?? "",
      machineId: props.machineId ?? "",
      spentOn: today,
      amount: "",
      paidTo: "",
      paymentMode: "",
      notes: "",
    },
  });

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    try {
      const res: CostResult = await createExpenseAction(orgId, slug, getValues());
      if (res.ok) {
        router.push(`/o/${slug}/finance`);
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
          label={t("expenses.field.category")}
          options={categories}
          error={err(errors.categoryId?.message)}
          {...register("categoryId")}
        />
        <TextField
          label={t("expenses.field.amount")}
          inputMode="decimal"
          autoComplete="off"
          error={err(errors.amount?.message)}
          {...register("amount")}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("expenses.field.date")}
          type="date"
          error={err(errors.spentOn?.message)}
          {...register("spentOn")}
        />
        <SelectField
          label={t("expenses.field.machine")}
          options={machines}
          emptyLabel={t("expenses.field.machine.none")}
          error={err(errors.machineId?.message)}
          {...register("machineId")}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("expenses.field.paidTo")}
          autoComplete="off"
          error={err(errors.paidTo?.message)}
          {...register("paidTo")}
        />
        <SelectField
          label={t("expenses.field.mode")}
          options={PAYMENT_MODES.map((m) => ({ value: m, label: t(paymentModeLabelKey(m)) }))}
          emptyLabel={t("expenses.field.mode.none")}
          error={err(errors.paymentMode?.message)}
          {...register("paymentMode")}
        />
      </div>
      <TextArea
        label={t("expenses.field.notes")}
        error={err(errors.notes?.message)}
        {...register("notes")}
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={`/o/${slug}/finance`}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("expenses.saving")}>
          {t("expenses.save")}
        </Button>
      </div>
    </form>
  );
}
