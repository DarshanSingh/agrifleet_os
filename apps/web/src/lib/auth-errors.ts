/**
 * Map Supabase Auth error codes to i18n keys. Raw auth messages are never shown.
 * Codes: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const AUTH_ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid_credentials: "auth.error.invalidCredentials",
  user_already_exists: "auth.error.emailTaken",
  email_exists: "auth.error.emailTaken",
  weak_password: "auth.error.weakPassword",
  over_request_rate_limit: "auth.error.rateLimited",
  over_email_send_rate_limit: "auth.error.rateLimited",
  email_not_confirmed: "auth.error.emailNotConfirmed",
  signup_disabled: "auth.error.signupDisabled",
  email_address_invalid: "validation.auth.email.invalid",
};

export function authErrorKey(code: string | null | undefined, status?: number): string {
  if (code && Object.hasOwn(AUTH_ERROR_KEYS, code))
    return AUTH_ERROR_KEYS[code] ?? "errors.unknown";
  if (status === 429) return "auth.error.rateLimited";
  if (status === 0 || status === undefined) return "errors.network";
  return "errors.unknown";
}
