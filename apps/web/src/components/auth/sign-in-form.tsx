"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { signInSchema, type SignInFormValues, type SignInInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { signInAction } from "@/app/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

interface Props {
  locale: Locale;
  next: string;
  initialErrorKey?: string | undefined;
}

export function SignInForm({ locale, next, initialErrorKey }: Props) {
  const t = translator(locale);
  const [formError, setFormError] = useState<string | undefined>(initialErrorKey);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormValues, unknown, SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      const result = await signInAction(values, next);
      // On success the action redirects and never returns.
      if (result && !result.ok) {
        for (const [field, key] of Object.entries(result.fieldErrors ?? {})) {
          if (field === "email" || field === "password") setError(field, { message: key });
        }
        setFormError(result.formError);
      }
    } catch (error) {
      if (isRedirect(error)) throw error;
      setFormError("errors.unknown");
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}

      <TextField
        label={t("auth.field.email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={t("auth.field.email.placeholder")}
        error={errors.email?.message ? t(errors.email.message) : undefined}
        {...register("email")}
      />

      <TextField
        label={t("auth.field.password")}
        type="password"
        autoComplete="current-password"
        error={errors.password?.message ? t(errors.password.message) : undefined}
        revealLabels={{ show: t("auth.field.password.show"), hide: t("auth.field.password.hide") }}
        {...register("password")}
      />

      <Button
        type="submit"
        fullWidth
        loading={isSubmitting}
        loadingText={t("auth.signIn.submitting")}
      >
        {t("auth.signIn.submit")}
      </Button>

      <p className="text-center text-sm text-ink-muted">
        {t("auth.signIn.noAccount")}{" "}
        <Link
          href={next && next !== "/" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
          className="font-semibold text-brand-dark underline-offset-4 hover:underline"
        >
          {t("auth.signIn.toSignUp")}
        </Link>
      </p>
    </form>
  );
}

/** Next.js signals a server-side redirect by throwing; let it propagate. */
export function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}
