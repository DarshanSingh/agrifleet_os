"use client";

import { LOCALES, translate, translator, type Locale } from "@agrifleet/i18n";
import { signUpSchema, type SignUpFormValues, type SignUpInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { signUpAction } from "@/app/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { isRedirect } from "./sign-in-form";

const FIELDS = ["fullName", "email", "password", "preferredLocale"] as const;
type Field = (typeof FIELDS)[number];
const isField = (f: string): f is Field => (FIELDS as readonly string[]).includes(f);

export function SignUpForm({ locale, next = "/" }: { locale: Locale; next?: string }) {
  const t = translator(locale);
  const [formError, setFormError] = useState<string | undefined>();
  const [checkEmail, setCheckEmail] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignUpFormValues, unknown, SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", preferredLocale: locale },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const result = await signUpAction(values, next);
      if (!result) return;
      if (result.ok) {
        setCheckEmail(result.checkEmail);
        return;
      }
      for (const [field, key] of Object.entries(result.fieldErrors ?? {})) {
        if (isField(field)) setError(field, { message: key });
      }
      setFormError(result.formError);
    } catch (error) {
      if (isRedirect(error)) throw error;
      setFormError("errors.unknown");
    }
  });

  if (checkEmail) {
    return (
      <Alert tone="success" title={t("auth.signUp.checkEmail.title")}>
        {t("auth.signUp.checkEmail.body", { email: checkEmail })}
      </Alert>
    );
  }

  const err = (key: string | undefined) => (key ? t(key) : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}

      <TextField
        label={t("auth.field.fullName")}
        autoComplete="name"
        placeholder={t("auth.field.fullName.placeholder")}
        error={err(errors.fullName?.message)}
        {...register("fullName")}
      />

      <TextField
        label={t("auth.field.email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={t("auth.field.email.placeholder")}
        error={err(errors.email?.message)}
        {...register("email")}
      />

      <TextField
        label={t("auth.field.password")}
        type="password"
        autoComplete="new-password"
        hint={t("auth.field.password.hint")}
        error={err(errors.password?.message)}
        revealLabels={{ show: t("auth.field.password.show"), hide: t("auth.field.password.hide") }}
        {...register("password")}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-semibold text-ink">
          {t("auth.field.language")}
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {LOCALES.map((l) => (
            <label
              key={l}
              lang={l}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 text-base has-[:checked]:border-brand-dark has-[:checked]:bg-brand-tint"
            >
              <input
                type="radio"
                value={l}
                className="size-4 accent-brand-dark"
                {...register("preferredLocale")}
              />
              {translate(l, `lang.${l}`)}
            </label>
          ))}
        </div>
        {errors.preferredLocale?.message ? (
          <p className="text-sm font-medium text-danger">{t(errors.preferredLocale.message)}</p>
        ) : null}
      </fieldset>

      <Button
        type="submit"
        fullWidth
        loading={isSubmitting}
        loadingText={t("auth.signUp.submitting")}
      >
        {t("auth.signUp.submit")}
      </Button>

      <p className="text-center text-sm text-ink-muted">
        {t("auth.signUp.haveAccount")}{" "}
        <Link
          href={next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          className="font-semibold text-brand-dark underline-offset-4 hover:underline"
        >
          {t("auth.signUp.toSignIn")}
        </Link>
      </p>
    </form>
  );
}
