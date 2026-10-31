import { describe, expect, it } from "vitest";
import { DB_ERROR_CODES, DB_ERROR_MESSAGE_KEYS, DbError, toDbError } from "./errors";

describe("toDbError", () => {
  it.each([
    ["22023", "invalid_input"],
    ["23514", "invalid_input"],
    ["23505", "slug_taken"],
    ["42501", "forbidden"],
    ["54000", "org_limit_reached"],
    ["PGRST301", "session_expired"],
    ["PGRST999", "unknown"],
    ["XX000", "unknown"],
  ] as const)("maps %s to %s", (code, expected) => {
    const err = toDbError({ code, message: "raw db message with +919800000000" });
    expect(err.code).toBe(expected);
    expect(err.sourceCode).toBe(code);
  });

  it("detects network failures without a code", () => {
    expect(toDbError({ code: "", message: "TypeError: fetch failed" }).code).toBe("network");
  });

  it("never carries the raw database message (may contain user data)", () => {
    const err = toDbError({ code: "23514", message: "value +919800000000 violates check" });
    expect(err.message).toBe("errors.invalidInput");
    expect(JSON.stringify({ ...err, message: err.message })).not.toContain("9800000000");
  });

  it("has an i18n key for every code", () => {
    for (const code of DB_ERROR_CODES) {
      expect(DB_ERROR_MESSAGE_KEYS[code]).toMatch(/^errors\./);
      expect(new DbError(code).message).toBe(DB_ERROR_MESSAGE_KEYS[code]);
    }
  });
});
