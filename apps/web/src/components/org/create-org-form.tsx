"use client";

import { previewOrgSlug } from "@agrifleet/domain";
import { LOCALES, translate, translator, type Locale } from "@agrifleet/i18n";
import {
  createOrganizationSchema,
  SLUG_PATTERN,
  type CreateOrganizationFormValues,
  type CreateOrganizationInput,
} from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { createOrganizationAction } from "@/app/actions/organizations";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceCards } from "@/components/ui/choice-cards";
import { TextField } from "@/components/ui/text-field";

const FIELDS = ["name", "slug", "stateCode", "district", "defaultLocale"] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function CreateOrgForm({ locale, cancelHref }: { locale: Locale; cancelHref?: string }) {
  const t = translator(locale);
  const [formError, setFormError] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CreateOrganizationFormValues, unknown, CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { name: "", slug: "", stateCode: "HR", district: "", defaultLocale: locale },
  });

  const name = useWatch({ control, name: "name" }) ?? "";
  const slug = (useWatch({ control, name: "slug" }) ?? "").trim().toLowerCase();
  const preview = slug && SLUG_PATTERN.test(slug) ? slug : name.trim() ? previewOrgSlug(name) : "";

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const result = await createOrganizationAction(values);
      if (!result) return;
      for (const [field, key] of Object.entries(result.fieldErrors ?? {})) {
        if (isField(field)) setError(field, { message: key });
      }
      setFormError(result.formError);
    } catch (error) {
      if (isRedirect(error)) throw error;
      setFormError("errors.unknown");
    }
  });

  const err = (key: string | undefined) => (key ? t(key) : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}

      <TextField
        label={t("org.field.name")}
        autoComplete="organization"
        placeholder={t("org.field.name.placeholder")}
        error={err(errors.name?.message)}
        {...register("name")}
      />

      <ChoiceCards
        legend={t("org.field.state")}
        columns={3}
        choices={[
          { value: "HR", label: t("org.state.HR") },
          { value: "PB", label: t("org.state.PB") },
          { value: "", label: t("org.state.other") },
        ]}
        error={err(errors.stateCode?.message)}
        inputProps={register("stateCode")}
      />

      <TextField
        label={t("org.field.district")}
        placeholder={t("org.field.district.placeholder")}
        error={err(errors.district?.message)}
        {...register("district")}
      />

      <ChoiceCards
        legend={t("org.field.locale")}
        choices={LOCALES.map((l) => ({ value: l, label: translate(l, `lang.${l}`), lang: l }))}
        error={err(errors.defaultLocale?.message)}
        inputProps={register("defaultLocale")}
      />

      <TextField
        label={t("org.field.slug")}
        autoCapitalize="none"
        spellCheck={false}
        placeholder={preview || "maan-balers"}
        hint={t("org.field.slug.hint")}
        error={err(errors.slug?.message)}
        {...register("slug")}
      />

      {preview ? (
        <p
          className="-mt-2 rounded-[var(--radius-control)] bg-brand-tint px-3 py-2 text-sm text-brand-dark"
          aria-live="polite"
        >
          {t("org.slugPreview", { slug: preview })}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {cancelHref ? (
          <Link
            href={cancelHref}
            className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-5 font-semibold text-brand-dark hover:bg-brand-tint"
          >
            {t("common.cancel")}
          </Link>
        ) : null}
        <Button type="submit" loading={isSubmitting} loadingText={t("onboarding.submitting")}>
          {t("onboarding.submit")}
        </Button>
      </div>
    </form>
  );
}
