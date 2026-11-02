"use client";

import { LOCALES, translate, translator, type Locale } from "@agrifleet/i18n";
import {
  updateOrganizationSchema,
  type UpdateOrganizationFormValues,
  type UpdateOrganizationInput,
} from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { updateOrganizationAction } from "@/app/actions/organizations";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceCards } from "@/components/ui/choice-cards";
import { TextField } from "@/components/ui/text-field";

const FIELDS = ["name", "stateCode", "district", "defaultLocale"] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function OrgSettingsForm({
  locale,
  orgId,
  initial,
}: {
  locale: Locale;
  orgId: string;
  initial: UpdateOrganizationFormValues;
}) {
  const t = translator(locale);
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UpdateOrganizationFormValues, unknown, UpdateOrganizationInput>({
    resolver: zodResolver(updateOrganizationSchema),
    defaultValues: initial,
  });

  const onSubmit = handleSubmit(async () => {
    setFormError(undefined);
    setSaved(false);
    try {
      const res = await updateOrganizationAction(orgId, getValues());
      if (res.ok) {
        setSaved(true);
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
      {saved ? <Alert tone="success">{t("settings.saved")}</Alert> : null}
      <TextField
        label={t("org.field.name")}
        autoComplete="organization"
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
        error={err(errors.district?.message)}
        {...register("district")}
      />
      <ChoiceCards
        legend={t("org.field.locale")}
        choices={LOCALES.map((l) => ({ value: l, label: translate(l, `lang.${l}`), lang: l }))}
        error={err(errors.defaultLocale?.message)}
        inputProps={register("defaultLocale")}
      />
      <div className="flex justify-end">
        <Button type="submit" loading={isSubmitting} loadingText={t("settings.saving")}>
          {t("settings.save")}
        </Button>
      </div>
    </form>
  );
}
