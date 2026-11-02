import { describe, expect, it } from "vitest";
import { expenseSchema, fuelSchema, maintenanceSchema } from "./costs";

const M = "11111111-1111-4111-8111-111111111111";
const C = "33333333-3333-4333-8333-333333333333";
const first = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error?.issues[0]?.message;

describe("fuelSchema", () => {
  it("parses litres, rupees and meter reading", () => {
    expect(
      fuelSchema.parse({
        machineId: M,
        filledOn: "2026-11-02",
        litres: "40.5",
        amount: "3,600",
        meterReading: "1520.5",
        station: "",
      }),
    ).toEqual({
      machineId: M,
      filledOn: "2026-11-02",
      litres: 40.5,
      amount: 360000,
      meterReading: 1520.5,
    });
  });
  it("needs litres", () => {
    expect(first(fuelSchema.safeParse({ machineId: M, filledOn: "2026-11-02", litres: "" }))).toBe(
      "validation.fuel.litres.invalid",
    );
    expect(first(fuelSchema.safeParse({ machineId: M, filledOn: "2026-11-02", litres: "0" }))).toBe(
      "validation.fuel.litres.invalid",
    );
  });
  it("amount is optional (own tank)", () => {
    expect(
      fuelSchema.parse({ machineId: M, filledOn: "2026-11-02", litres: "20", amount: "" }).amount,
    ).toBeUndefined();
  });
});

describe("maintenanceSchema", () => {
  it("defaults to an open breakdown", () => {
    expect(
      maintenanceSchema.parse({
        machineId: M,
        reportedOn: "2026-11-02",
        description: " Knotter  not tying ",
      }),
    ).toEqual({
      machineId: M,
      reportedOn: "2026-11-02",
      description: "Knotter not tying",
      kind: "breakdown",
      status: "open",
    });
  });
  it("cost in paise; fixed date not before reported", () => {
    expect(
      maintenanceSchema.parse({
        machineId: M,
        reportedOn: "2026-11-01",
        description: "x2",
        cost: "2500",
        status: "fixed",
        fixedOn: "2026-11-02",
      }).cost,
    ).toBe(250000);
    expect(
      first(
        maintenanceSchema.safeParse({
          machineId: M,
          reportedOn: "2026-11-02",
          description: "x2",
          fixedOn: "2026-11-01",
        }),
      ),
    ).toBe("validation.maintenance.fixedOn.beforeReported");
  });
  it("needs a description", () => {
    expect(
      first(
        maintenanceSchema.safeParse({ machineId: M, reportedOn: "2026-11-02", description: "" }),
      ),
    ).toBe("validation.maintenance.description.required");
  });
});

describe("expenseSchema", () => {
  it("needs an amount above zero", () => {
    expect(
      first(expenseSchema.safeParse({ categoryId: C, spentOn: "2026-11-02", amount: "" })),
    ).toBe("validation.expense.amount.invalid");
    expect(
      first(expenseSchema.safeParse({ categoryId: C, spentOn: "2026-11-02", amount: "0" })),
    ).toBe("validation.expense.amount.invalid");
  });
  it("parses a cash payment for a machine", () => {
    expect(
      expenseSchema.parse({
        categoryId: C,
        machineId: M,
        spentOn: "2026-11-02",
        amount: "5000",
        paymentMode: "cash",
        paidTo: " Ramu ",
      }),
    ).toEqual({
      categoryId: C,
      machineId: M,
      spentOn: "2026-11-02",
      amount: 500000,
      paymentMode: "cash",
      paidTo: "Ramu",
    });
  });
  it("rejects an unknown payment mode", () => {
    expect(
      first(
        expenseSchema.safeParse({
          categoryId: C,
          spentOn: "2026-11-02",
          amount: "1",
          paymentMode: "cheque",
        }),
      ),
    ).toBe("validation.expense.mode.invalid");
  });
});
