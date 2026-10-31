import { authErrorKey } from "@agrifleet/db";
import { LOCALES, translate } from "@agrifleet/i18n";
import {
  signInSchema,
  signUpSchema,
  type SignInFormValues,
  type SignInInput,
  type SignUpFormValues,
  type SignUpInput,
} from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Alert, Button, ChoiceCards, TextField } from "@/components/ui";
import { useAppState } from "@/lib/app-state";
import { getSupabase } from "@/lib/supabase";

export function SignInForm() {
  const { t } = useAppState();
  const [formError, setFormError] = useState<string>();
  const { control, handleSubmit, formState } = useForm<SignInFormValues, unknown, SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const { error } = await getSupabase().auth.signInWithPassword(values);
      if (error) setFormError(authErrorKey(error.code, error.status));
      // On success the auth listener updates the session and the router moves on.
    } catch {
      setFormError("errors.network");
    }
  });

  const err = (k?: string) => (k ? t(k) : undefined);
  return (
    <>
      {formError ? <Alert>{t(formError)}</Alert> : null}
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={t("auth.field.email")}
            placeholder={t("auth.field.email.placeholder")}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={t("auth.field.password")}
            secure
            autoComplete="current-password"
            textContentType="password"
            revealLabels={{
              show: t("auth.field.password.show"),
              hide: t("auth.field.password.hide"),
            }}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Button
        label={t("auth.signIn.submit")}
        loading={formState.isSubmitting}
        loadingLabel={t("auth.signIn.submitting")}
        onPress={() => void submit()}
      />
    </>
  );
}

export function SignUpForm() {
  const { t, locale, setLocale } = useAppState();
  const [formError, setFormError] = useState<string>();
  const [checkEmail, setCheckEmail] = useState<string>();
  const { control, handleSubmit, formState } = useForm<SignUpFormValues, unknown, SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", preferredLocale: locale },
  });

  const submit = handleSubmit(async ({ fullName, email, password, preferredLocale }) => {
    setFormError(undefined);
    try {
      const { data, error } = await getSupabase().auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, preferred_locale: preferredLocale } },
      });
      if (error) {
        setFormError(authErrorKey(error.code, error.status));
        return;
      }
      setLocale(preferredLocale);
      if (!data.session) setCheckEmail(email); // email confirmation required (cloud)
    } catch {
      setFormError("errors.network");
    }
  });

  if (checkEmail) {
    return (
      <Alert tone="success">{`${t("auth.signUp.checkEmail.title")}. ${t("auth.signUp.checkEmail.body", { email: checkEmail })}`}</Alert>
    );
  }

  const err = (k?: string) => (k ? t(k) : undefined);
  return (
    <>
      {formError ? <Alert>{t(formError)}</Alert> : null}
      <Controller
        control={control}
        name="fullName"
        render={({ field, fieldState }) => (
          <TextField
            label={t("auth.field.fullName")}
            placeholder={t("auth.field.fullName.placeholder")}
            autoComplete="name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={t("auth.field.email")}
            placeholder={t("auth.field.email.placeholder")}
            autoCapitalize="none"
            keyboardType="email-address"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={t("auth.field.password")}
            secure
            autoComplete="new-password"
            hint={t("auth.field.password.hint")}
            revealLabels={{
              show: t("auth.field.password.show"),
              hide: t("auth.field.password.hide"),
            }}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="preferredLocale"
        render={({ field }) => (
          <ChoiceCards
            legend={t("auth.field.language")}
            options={LOCALES.map((l) => ({ value: l, label: translate(l, `lang.${l}`) }))}
            value={field.value ?? locale}
            onChange={field.onChange}
          />
        )}
      />
      <Button
        label={t("auth.signUp.submit")}
        loading={formState.isSubmitting}
        loadingLabel={t("auth.signUp.submitting")}
        onPress={() => void submit()}
      />
    </>
  );
}
