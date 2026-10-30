// These tests prove the shared lint config actually enforces the security
// guardrails every workspace inherits, so a config change can't silently drop them.
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import base from "../eslint/base.js";

const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: base });

async function ruleIdsFor(code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: "sample.ts" });
  return (result?.messages ?? []).map((m) => m.ruleId ?? "parse-error");
}

describe("shared ESLint guardrails", () => {
  it("rejects references to a service-role env var", async () => {
    const ids = await ruleIdsFor("export const k = process.env.SUPABASE_SERVICE_ROLE_KEY;\n");
    expect(ids).toContain("no-restricted-syntax");
  });

  it("rejects service-role string literals", async () => {
    const ids = await ruleIdsFor('export const name = "SUPABASE_SERVICE_ROLE_KEY";\n');
    expect(ids).toContain("no-restricted-syntax");
  });

  it("rejects console.log", async () => {
    const ids = await ruleIdsFor('console.log("customer phone");\n');
    expect(ids).toContain("no-console");
  });

  it("rejects explicit any", async () => {
    const ids = await ruleIdsFor("export const x: any = 1;\n");
    expect(ids).toContain("@typescript-eslint/no-explicit-any");
  });

  it("accepts clean code", async () => {
    const ids = await ruleIdsFor("export const sum = (a: number, b: number): number => a + b;\n");
    expect(ids).toEqual([]);
  });
});
