import { describe, expect, it } from "vitest";
import { catalogNameSchema, machineSchema } from "./machine";

const CAT = "11111111-1111-4111-8111-111111111111";
const UNIT = "22222222-2222-4222-8222-222222222222";
const err = (input: unknown) => {
  const r = machineSchema.safeParse(input);
  return r.success ? null : r.error.issues[0]?.message;
};

describe("machineSchema", () => {
  it("cleans a full form and converts the rate to paise", () => {
    expect(
      machineSchema.parse({
        name: "  Baler   1 ",
        categoryId: CAT,
        registrationNo: "hr-56 a 1234",
        makeModel: " Class Markant ",
        yearOfPurchase: " 2021 ",
        defaultUnitId: UNIT,
        defaultRate: "₹45.50",
        notes: "",
      }),
    ).toEqual({
      name: "Baler 1",
      categoryId: CAT,
      registrationNo: "HR56A1234",
      makeModel: "Class Markant",
      yearOfPurchase: 2021,
      status: "active",
      defaultUnitId: UNIT,
      defaultRatePaise: 4550,
    });
  });

  it("accepts a minimal machine with blanks", () => {
    expect(
      machineSchema.parse({
        name: "Rake",
        categoryId: CAT,
        registrationNo: "",
        yearOfPurchase: "",
        defaultUnitId: "",
        defaultRate: "",
      }),
    ).toEqual({ name: "Rake", categoryId: CAT, status: "active" });
  });

  it.each([
    [{ name: "R", categoryId: CAT }, "validation.machine.name.tooShort"],
    [{ name: "Rake", categoryId: "" }, "validation.machine.category.required"],
    [
      { name: "Rake", categoryId: CAT, registrationNo: "HR" },
      "validation.machine.registration.invalid",
    ],
    [{ name: "Rake", categoryId: CAT, yearOfPurchase: "1800" }, "validation.machine.year.invalid"],
    [{ name: "Rake", categoryId: CAT, yearOfPurchase: "20x1" }, "validation.machine.year.invalid"],
    [
      { name: "Rake", categoryId: CAT, defaultRate: "abc", defaultUnitId: UNIT },
      "validation.machine.rate.invalid",
    ],
    [
      { name: "Rake", categoryId: CAT, defaultRate: "2000000", defaultUnitId: UNIT },
      "validation.machine.rate.invalid",
    ],
    [
      { name: "Rake", categoryId: CAT, defaultRate: "45" },
      "validation.machine.unit.requiredForRate",
    ],
  ])("rejects %j", (input, key) => {
    expect(err(input)).toBe(key);
  });
});

describe("catalogNameSchema", () => {
  it("cleans and limits names", () => {
    expect(catalogNameSchema.parse("  Super   seeder ")).toBe("Super seeder");
    expect(catalogNameSchema.safeParse("   ").success).toBe(false);
    expect(catalogNameSchema.safeParse("x".repeat(31)).success).toBe(false);
  });
});
