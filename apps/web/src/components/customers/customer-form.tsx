"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { customerSchema, type CustomerFormValues, type CustomerInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import {
  createCustomerAction,
  updateCustomerAction,
  type CustomerResult,
} from "@/app/actions/customers";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";

const FIELDS = ["name", "phone", "village", "notes"] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function CustomerForm({
  locale,
  orgId,
  slug,
  customerId,
  initial,
  returnTo,
}: {
  locale: Locale;
  orgId: string;
  slug: string;
  customerId?: string;
  initial?: Partial<CustomerFormValues>;
  /** Same-org path to return to after adding (e.g. the job form), with ?customer=<id>. */
  returnTo?: string;
}) {
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues, unknown, CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: "", phone: "", village: "", notes: "", ...initial },
  });

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    const raw = getValues();
    try {
      const res: CustomerResult = customerId
        ? await updateCustomerAction(orgId, slug, customerId, raw)
        : await createCustomerAction(orgId, slug, raw);
      if (res.ok) {
        router.push(
          returnTo
            ? `${returnTo}${returnTo.includes("?") ? "&" : "?"}customer=${res.id}`
            : `/o/${slug}/customers/${res.id}`,
        );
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
  const err = (k: string | undefined) => (k ? t(k) : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}
      <TextField
        label={t("customers.field.name")}
        placeholder={t("customers.field.name.placeholder")}
        autoComplete="off"
        error={err(errors.name?.message)}
        {...register("name")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label={t("customers.field.phone")}
          placeholder={t("customers.field.phone.placeholder")}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          error={err(errors.phone?.message)}
          {...register("phone")}
        />
        <TextField
          label={t("customers.field.village")}
          autoComplete="off"
          error={err(errors.village?.message)}
          {...register("village")}
        />
      </div>
      <TextArea
        label={t("customers.field.notes")}
        error={err(errors.notes?.message)}
        {...register("notes")}
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={
            customerId ? `/o/${slug}/customers/${customerId}` : (returnTo ?? `/o/${slug}/customers`)
          }
          className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
        >
          {t("common.cancel")}
        </Link>
        <Button type="submit" loading={isSubmitting} loadingText={t("customers.saving")}>
          {t("customers.save")}
        </Button>
      </div>
    </form>
  );
}
