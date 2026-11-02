import type { z } from "zod";
import { DbError, toDbError, type SupabaseLikeError } from "./errors";

/** Table writes: unique clashes are "duplicate", foreign-key misses are "invalid_input". */
export const failWrite = (error: SupabaseLikeError): never => {
  if (error.code === "23505") throw new DbError("duplicate", { sourceCode: "23505" });
  if (error.code === "23503") throw new DbError("invalid_input", { sourceCode: "23503" });
  throw toDbError(error);
};

/** Validate before any request; field errors carry i18n keys. */
export function parseOrThrow<S extends z.ZodType>(schema: S, values: unknown): z.output<S> {
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    throw new DbError("invalid_input", { fieldErrors });
  }
  return parsed.data;
}

/** Characters with meaning in PostgREST filter syntax are dropped from search text. */
export const searchTerm = (q: string) =>
  q
    .replace(/[%_,.()*\\:"']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
