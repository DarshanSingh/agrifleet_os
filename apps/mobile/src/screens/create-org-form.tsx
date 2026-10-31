import {
  createOrganization,
  DB_ERROR_MESSAGE_KEYS,
  DbError,
  type Organization,
} from "@agrifleet/db";
import { previewOrgSlug } from "@agrifleet/domain";
import { LOCALES, translate } from "@agrifleet/i18n";
import {
  createOrganizationSchema,
  SLUG_PATTERN,
  type CreateOrganizationFormValues,
  type CreateOrganizationInput,
} from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Alert, Button, ChoiceCards, Muted, TextField } from "@/components/ui";
import { useAppState } from "@/lib/app-state";
import { getSupabase } from "@/lib/supabase";

/** Same rules and database function as the web form. The owner is always the signed-in user. */
export function CreateOrgForm({ onCreated }: { onCreated: (org: Organization) => void }) {
  const { t, locale } = useAppState();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string>();
  const { control, handleSubmit, setError, formState } = useForm<
    CreateOrganizationFormValues,
    unknown,
    CreateOrganizationInput
  >({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { name: "", slug: "", stateCode: "HR", district: "", defaultLocale: locale },
  });
  const name = useWatch({ control, name: "name" }) ?? "";
  const slug = (useWatch({ control, name: "slug" }) ?? "").trim().toLowerCase();
  const preview = slug && SLUG_PATTERN.test(slug) ? slug : name.trim() ? previewOrgSlug(name) : "";

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const org = await createOrganization(getSupabase(), values);
      await queryClient.invalidateQueries({ queryKey: ["memberships"] });
      onCreated(org);
    } catch (e) {
      if (!(e instanceof DbError)) return setFormError("errors.unknown");
      if (e.code === "slug_taken")
        return setError("slug", { message: DB_ERROR_MESSAGE_KEYS.slug_taken });
      for (const [f, k] of Object.entries(e.fieldErrors)) {
        if (f === "name" || f === "slug" || f === "stateCode" || f === "district")
          setError(f, { message: k });
      }
      setFormError(DB_ERROR_MESSAGE_KEYS[e.code]);
    }
  });

  const err = (k?: string) => (k ? t(k) : undefined);
  return (
    <>
      {formError ? <Alert>{t(formError)}</Alert> : null}
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <TextField
            label={t("org.field.name")}
            placeholder={t("org.field.name.placeholder")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="stateCode"
        render={({ field }) => (
          <ChoiceCards
            legend={t("org.field.state")}
            options={[
              { value: "HR", label: t("org.state.HR") },
              { value: "PB", label: t("org.state.PB") },
              { value: "", label: t("org.state.other") },
            ]}
            value={field.value ?? ""}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="district"
        render={({ field, fieldState }) => (
          <TextField
            label={t("org.field.district")}
            placeholder={t("org.field.district.placeholder")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="defaultLocale"
        render={({ field }) => (
          <ChoiceCards
            legend={t("org.field.locale")}
            options={LOCALES.map((l) => ({ value: l, label: translate(l, `lang.${l}`) }))}
            value={field.value ?? locale}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="slug"
        render={({ field, fieldState }) => (
          <TextField
            label={t("org.field.slug")}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={preview || "maan-balers"}
            hint={t("org.field.slug.hint")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      {preview ? <Muted>{t("org.slugPreview", { slug: preview })}</Muted> : null}
      <Button
        label={t("onboarding.submit")}
        loading={formState.isSubmitting}
        loadingLabel={t("onboarding.submitting")}
        onPress={() => void submit()}
      />
    </>
  );
}
