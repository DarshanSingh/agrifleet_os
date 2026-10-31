/* eslint-disable no-restricted-syntax -- these tests prove admin keys are REJECTED */
import { describe, expect, it } from "vitest";
import { parsePublicSupabaseEnv, SupabaseEnvError } from "./env";

const b64url = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const fakeJwt = (payload: object) =>
  `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.sig`;

const ANON_JWT = fakeJwt({ iss: "supabase-demo", role: "anon" });
const ADMIN_JWT = fakeJwt({ iss: "supabase-demo", role: "service_role" });
const SRC = "test env";

const parse = (url: string | undefined, publishableKey: string | undefined) =>
  parsePublicSupabaseEnv({ url, publishableKey }, SRC);

describe("parsePublicSupabaseEnv", () => {
  it("accepts an https project URL with a publishable key", () => {
    expect(parse("https://abcd.supabase.co/", "sb_publishable_abc123")).toEqual({
      url: "https://abcd.supabase.co",
      publishableKey: "sb_publishable_abc123",
    });
  });

  it("accepts a legacy anon JWT", () => {
    expect(parse("https://abcd.supabase.co", ANON_JWT).publishableKey).toBe(ANON_JWT);
  });

  it.each([
    "http://127.0.0.1:55321",
    "http://localhost:55321",
    "http://192.168.1.20:55321",
    "http://10.0.2.2:55321",
  ])("allows http for local development host %s", (url) => {
    expect(parse(url, "sb_publishable_x").url).toBe(new URL(url).origin);
  });

  it("rejects http for public hosts", () => {
    expect(() => parse("http://abcd.supabase.co", "sb_publishable_x")).toThrow(/must use https/);
  });

  it("rejects a malformed URL", () => {
    expect(() => parse("not a url", "sb_publishable_x")).toThrow(/not a valid URL/);
  });

  it("rejects a secret key", () => {
    expect(() => parse("https://abcd.supabase.co", "sb_secret_abc")).toThrow(SupabaseEnvError);
    expect(() => parse("https://abcd.supabase.co", "sb_secret_abc")).toThrow(/secret\/admin key/);
  });

  it("rejects a legacy service-role JWT", () => {
    expect(() => parse("https://abcd.supabase.co", ADMIN_JWT)).toThrow(/secret\/admin key/);
  });

  it("rejects unknown key formats", () => {
    expect(() => parse("https://abcd.supabase.co", "hello")).toThrow(
      /not a recognised.*starts with neither/,
    );
    expect(() => parse("https://abcd.supabase.co", "eyJhbGci.eyJyb2xl\nIjoi.sig")).toThrow(
      /cut off or a line break/,
    );
    expect(() => parse("https://abcd.supabase.co", '"sb_publishable_x"')).toThrow(
      /spaces or quotes/,
    );
    expect(() => parse("https://abcd.supabase.co", fakeJwt({ role: "authenticated" }))).toThrow(
      /not a recognised/,
    );
  });

  it("names every missing value and the source", () => {
    expect(() => parse(undefined, " ")).toThrow(
      "test env: missing Supabase URL and Supabase publishable key. See docs/ENV.md.",
    );
  });

  it("never echoes the key in error messages", () => {
    const secret = "sb_secret_DO_NOT_LEAK_123";
    try {
      parse("https://abcd.supabase.co", secret);
      expect.unreachable();
    } catch (e) {
      expect(String((e as Error).message)).not.toContain("DO_NOT_LEAK");
    }
  });
});
