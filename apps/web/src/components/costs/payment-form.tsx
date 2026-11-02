"use client";

import { formatINR, RECEIPT_MODES, paymentModeLabelKey } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { paymentSchema, type PaymentFormValues, type PaymentInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { createPaymentAction, type CostResult } from "@/app/actions/costs";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

const FIELDS = [
  "customerId",
  "jobId",
  "receivedOn",
  "amount",
  "mode",
  "reference",
  "notes",
] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function PaymentForm(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  customers: readonly { value: string; label: string; duePaise: number }[];
  today: string;
  customerId?: string;
  job?: { id: string; label: string; duePaise: number | null };
  returnTo: string;
}) {
  const { locale, orgId, slug, customers, today, job } = props;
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
  } = useForm<PaymentFormValues, unknown, PaymentInput>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      customerId: job ? "" : (props.customerId ?? ""),
      jobId: job?.id ?? "",
      receivedOn: today,
      amount: "",
      mode: "",
      reference: "",
      notes: "",
    },
  });
  const customerId = useWatch({ control, name: "customerId" });
  const due = job
    ? job.duePaise
    : (customers.find((c) => c.value === customerId)?.duePaise ?? null);

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    try {
      const res: CostResult = await createPaymentAction(orgId, slug, getValues());
      if (res.ok) {
        router.push(props.returnTo);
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
      {job ? (
        <p className="rounded-[var(--radius-control)] bg-canvas px-4 py-3 text-ink">
          <span className="text-sm text-ink-muted">{t("payments.field.job")}: </span>
          <span className="font-semibold">{job.label}</span>
        </p>
      ) : null}
      {/* For a job, the database takes the customer from the job. */}
      {!job ? (
        <SelectField
          label={t("payments.field.customer")}
          options={customers}
          emptyLabel={t("payments.field.customer.choose")}
          error={err(errors.customerId?.message)}
          {...register("customerId")}
        />
      ) : null}
      {due !== null && due > 0 ? (
        <p className="font-semibold text-ink" data-testid="payment-due">
          {t("payments.field.due", { amount: formatINR(due, locale) })}
        </p>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("payments.field.amount")}
          inputMode="decimal"
          autoComplete="off"
          error={err(errors.amount?.message)}
          {...register("amount")}
        />
        <TextField
          label={t("payments.field.date")}
          type="date"
          error={err(errors.receivedOn?.message)}
          {...register("receivedOn")}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label={t("payments.field.mode")}
          options={RECEIPT_MODES.map((m) => ({ value: m, label: t(paymentModeLabelKey(m)) }))}
          emptyLabel={t("payments.field.mode.none")}
          error={err(errors.mode?.message)}
          {...register("mode")}
        />
        <TextField
          label={t("payments.field.reference")}
          autoComplete="off"
          error={err(errors.reference?.message)}
          {...register("reference")}
        />
      </div>
      <TextArea
        label={t("payments.field.notes")}
        error={err(errors.notes?.message)}
        {...register("notes")}
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={props.returnTo}
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("payments.saving")}>
          {t("payments.save")}
        </Button>
      </div>
    </form>
  );
}
