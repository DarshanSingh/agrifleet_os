import {
  BILLING_UNIT_CODES,
  EXPENSE_CATEGORY_CODES,
  MAINTENANCE_KINDS,
  MAINTENANCE_STATUSES,
  PAYMENT_MODES,
  JOB_STATUSES,
  MACHINE_CATEGORY_CODES,
  MACHINE_STATUSES,
  NAV_ITEMS,
  NAV_SECTION_ORDER,
  ROLE_LABEL_KEYS,
} from "@agrifleet/domain";
import { DB_ERROR_MESSAGE_KEYS } from "@agrifleet/db";
import {
  AUTH_VALIDATION_KEYS,
  ORG_VALIDATION_KEYS,
  COST_VALIDATION_KEYS,
  CUSTOMER_VALIDATION_KEYS,
  JOB_VALIDATION_KEYS,
  MACHINE_VALIDATION_KEYS,
  PAYMENT_VALIDATION_KEYS,
  TEAM_VALIDATION_KEYS,
} from "@agrifleet/validation";
import { describe, expect, it } from "vitest";
import { en, hi, isMessageKey, localeFromAcceptLanguage, translate, translator } from "./index";

describe("catalogs", () => {
  it("have exactly the same keys in Hindi and English", () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
  });

  it("have no empty strings", () => {
    for (const catalog of [en, hi]) {
      for (const [key, value] of Object.entries(catalog)) expect(value.trim(), key).not.toBe("");
    }
  });

  it("use the same {placeholders} in both languages", () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(vars(hi[key]), key).toEqual(vars(en[key]));
    }
  });

  it("actually translate (Hindi copy is in Devanagari)", () => {
    expect(hi["auth.signIn.title"]).toMatch(/[ऀ-ॿ]/);
  });
});

describe("every key used by other packages exists", () => {
  const used = [
    ...Object.values(ROLE_LABEL_KEYS),
    ...NAV_ITEMS.map((i) => i.labelKey),
    ...NAV_SECTION_ORDER.map((s) => `nav.section.${s}`),
    ...Object.values(DB_ERROR_MESSAGE_KEYS),
    ...AUTH_VALIDATION_KEYS,
    ...ORG_VALIDATION_KEYS,
    ...TEAM_VALIDATION_KEYS,
    ...MACHINE_VALIDATION_KEYS,
    ...MACHINE_CATEGORY_CODES.map((c) => `machines.category.${c}`),
    ...BILLING_UNIT_CODES.map((c) => `machines.unit.${c}`),
    ...MACHINE_STATUSES.map((s) => `machines.status.${s}`),
    ...CUSTOMER_VALIDATION_KEYS,
    ...COST_VALIDATION_KEYS,
    ...PAYMENT_VALIDATION_KEYS,
    ...EXPENSE_CATEGORY_CODES.map((c) => `expenses.category.${c}`),
    ...PAYMENT_MODES.map((m) => `expenses.mode.${m}`),
    ...MAINTENANCE_KINDS.map((k) => `maintenance.kind.${k}`),
    ...MAINTENANCE_STATUSES.map((s) => `maintenance.status.${s}`),
    ...JOB_VALIDATION_KEYS,
    ...JOB_STATUSES.map((s) => `jobs.status.${s}`),
  ];
  it.each(used)("%s", (key) => {
    expect(isMessageKey(key)).toBe(true);
  });
});

describe("translate", () => {
  it("interpolates variables", () => {
    expect(translate("en", "home.greeting", { name: "Ramesh" })).toBe("Namaste, Ramesh");
    expect(translate("hi", "home.greeting", { name: "रमेश" })).toBe("नमस्ते, रमेश");
  });

  it("leaves unknown placeholders visible rather than inventing values", () => {
    expect(translate("en", "home.greeting")).toBe("Namaste, {name}");
  });

  it("falls back to the generic error for unknown keys, never showing raw keys", () => {
    expect(translate("en", "errors.fromTheFuture")).toBe(en["errors.unknown"]);
    expect(translate("hi", "nope")).toBe(hi["errors.unknown"]);
  });

  it("does not treat prototype names as keys", () => {
    expect(isMessageKey("toString")).toBe(false);
  });

  it("binds a locale with translator()", () => {
    expect(translator("hi")("auth.signOut")).toBe("लॉग आउट");
  });
});

describe("localeFromAcceptLanguage", () => {
  it.each([
    [null, "hi"],
    ["", "hi"],
    ["en-IN,en;q=0.9", "en"],
    ["en-IN,hi;q=0.8", "hi"],
    ["hi-IN", "hi"],
    ["pa-IN,pa;q=0.9", "hi"],
    ["fr-FR,en;q=0.5", "en"],
  ])("%s -> %s", (header, expected) => {
    expect(localeFromAcceptLanguage(header)).toBe(expected);
  });
});
