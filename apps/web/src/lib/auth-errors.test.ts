import { isMessageKey } from "@agrifleet/i18n";
import { describe, expect, it } from "vitest";
import { authErrorKey } from "./auth-errors";

describe("authErrorKey", () => {
  it.each([
    ["invalid_credentials", 400, "auth.error.invalidCredentials"],
    ["user_already_exists", 422, "auth.error.emailTaken"],
    ["email_exists", 422, "auth.error.emailTaken"],
    ["weak_password", 422, "auth.error.weakPassword"],
    ["over_request_rate_limit", 429, "auth.error.rateLimited"],
    ["email_not_confirmed", 400, "auth.error.emailNotConfirmed"],
    ["signup_disabled", 422, "auth.error.signupDisabled"],
    [undefined, 429, "auth.error.rateLimited"],
    [undefined, 0, "errors.network"],
    ["something_new", 500, "errors.unknown"],
  ] as const)("%s (%s) -> %s", (code, status, expected) => {
    expect(authErrorKey(code, status)).toBe(expected);
  });

  it("only produces keys that exist in the catalogs", () => {
    const codes = [
      "invalid_credentials",
      "user_already_exists",
      "email_exists",
      "weak_password",
      "over_request_rate_limit",
      "over_email_send_rate_limit",
      "email_not_confirmed",
      "signup_disabled",
      "email_address_invalid",
      "unknown",
    ];
    for (const code of codes) expect(isMessageKey(authErrorKey(code, 400))).toBe(true);
  });

  it("does not treat prototype names as codes", () => {
    expect(authErrorKey("constructor", 400)).toBe("errors.unknown");
  });
});
