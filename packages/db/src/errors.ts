/**
 * Turns Supabase/PostgREST errors into a small set of codes the UI can translate.
 * Raw database messages are never shown to users and never logged with input
 * values, so customer data cannot leak through error paths.
 */

export const DB_ERROR_CODES = [
  "invalid_input",
  "forbidden",
  "session_expired",
  "slug_taken",
  "org_limit_reached",
  "not_found",
  "already_member",
  "too_many_invites",
  "duplicate",
  "network",
  "unknown",
] as const;

export type DbErrorCode = (typeof DB_ERROR_CODES)[number];

/** i18n keys, resolved by packages/i18n. */
export const DB_ERROR_MESSAGE_KEYS: Readonly<Record<DbErrorCode, string>> = {
  invalid_input: "errors.invalidInput",
  forbidden: "errors.forbidden",
  session_expired: "errors.sessionExpired",
  slug_taken: "errors.slugTaken",
  org_limit_reached: "errors.orgLimitReached",
  not_found: "errors.notFound",
  already_member: "errors.alreadyMember",
  too_many_invites: "errors.tooManyInvites",
  duplicate: "errors.duplicate",
  network: "errors.network",
  unknown: "errors.unknown",
};

export class DbError extends Error {
  override readonly name = "DbError";
  readonly code: DbErrorCode;
  /** Postgres SQLSTATE or PostgREST code, for logs. Never contains user data. */
  readonly sourceCode: string | undefined;
  /** Field-level i18n keys for invalid_input raised before the request. */
  readonly fieldErrors: Readonly<Record<string, string>>;

  constructor(
    code: DbErrorCode,
    options: { sourceCode?: string; fieldErrors?: Record<string, string>; cause?: unknown } = {},
  ) {
    super(DB_ERROR_MESSAGE_KEYS[code], options.cause === undefined ? {} : { cause: options.cause });
    this.code = code;
    this.sourceCode = options.sourceCode;
    this.fieldErrors = options.fieldErrors ?? {};
  }
}

/** Shape shared by PostgrestError and AuthError that we rely on. */
export interface SupabaseLikeError {
  readonly code?: string | null;
  readonly message?: string | null;
}

/** SQLSTATEs raised deliberately by our database functions (see migration 0002). */
const SQLSTATE_MAP: Readonly<Record<string, DbErrorCode>> = {
  "22023": "invalid_input", // invalid_parameter_value
  "23514": "invalid_input", // check_violation
  "23502": "invalid_input", // not_null_violation
  "22001": "invalid_input", // string_data_right_truncation
  "23505": "slug_taken", // unique_violation from create_organization (table writes map it to "duplicate")
  "42501": "forbidden", // insufficient_privilege / not signed in
  "54000": "org_limit_reached", // program_limit_exceeded
  P0002: "not_found", // no_data_found (also used for "not yours", so nothing leaks)
};

export function toDbError(error: SupabaseLikeError): DbError {
  const code = error.code ?? "";

  const mapped = SQLSTATE_MAP[code];
  if (mapped) return new DbError(mapped, { sourceCode: code });

  // PostgREST 3xx codes are JWT problems (expired/invalid token).
  if (/^PGRST3\d\d$/.test(code)) return new DbError("session_expired", { sourceCode: code });

  if (code === "" && /fetch|network|timed? ?out|ECONN/i.test(error.message ?? "")) {
    return new DbError("network");
  }

  return code ? new DbError("unknown", { sourceCode: code }) : new DbError("unknown");
}
