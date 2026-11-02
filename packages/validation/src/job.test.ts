import { describe, expect, it } from "vitest";
import { customerSchema } from "./customer";
import { jobProgressSchema, jobSchema } from "./job";

const M = "11111111-1111-4111-8111-111111111111";
const C = "33333333-3333-4333-8333-333333333333";
const first = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error?.issues[0]?.message;

describe("customerSchema", () => {
  it("cleans and normalises", () => {
    expect(
      customerSchema.parse({
        name: "  Ramesh   Kumar ",
        phone: "98123 45678",
        village: " Sathan ",
        notes: "",
      }),
    ).toEqual({ name: "Ramesh Kumar", phone: "+919812345678", village: "Sathan" });
  });
  it("rejects a bad phone", () => {
    expect(first(customerSchema.safeParse({ name: "Ramesh", phone: "12345" }))).toBe(
      "validation.phone.invalid",
    );
  });
  it("requires a name", () => {
    expect(first(customerSchema.safeParse({ name: " " }))).toBe(
      "validation.customer.name.required",
    );
  });
});

describe("jobSchema", () => {
  const base = { machineId: M, workDate: "2026-11-02" };

  it("accepts a booking for a customer", () => {
    expect(jobSchema.parse({ ...base, customerId: C })).toEqual({
      ...base,
      customerId: C,
      status: "booked",
    });
  });
  it("accepts finished field work typed by an operator", () => {
    expect(
      jobSchema.parse({
        ...base,
        farmerName: "Balwan",
        farmerPhone: "9812345678",
        quantity: "2.5",
        baleCount: "120",
        status: "done",
      }),
    ).toEqual({
      ...base,
      farmerName: "Balwan",
      farmerPhone: "+919812345678",
      quantity: 2.5,
      baleCount: 120,
      status: "done",
    });
  });
  it("needs a customer or a farmer name", () => {
    expect(first(jobSchema.safeParse(base))).toBe("validation.job.farmer.required");
  });
  it("needs a quantity when done", () => {
    expect(first(jobSchema.safeParse({ ...base, farmerName: "Balwan", status: "done" }))).toBe(
      "validation.job.quantity.requiredWhenDone",
    );
  });
  it("converts the rate to paise and rejects bad numbers", () => {
    expect(jobSchema.parse({ ...base, customerId: C, rate: "1,200.50" }).ratePaise).toBe(120050);
    expect(first(jobSchema.safeParse({ ...base, customerId: C, quantity: "1.2345" }))).toBe(
      "validation.job.quantity.invalid",
    );
    expect(first(jobSchema.safeParse({ ...base, customerId: C, workDate: "02/11/2026" }))).toBe(
      "validation.job.date.invalid",
    );
  });
  it("needs a machine", () => {
    expect(first(jobSchema.safeParse({ workDate: "2026-11-02", customerId: C }))).toBe(
      "validation.job.machine.required",
    );
  });
});

describe("jobProgressSchema", () => {
  it("finishing needs a quantity", () => {
    expect(first(jobProgressSchema.safeParse({ status: "done" }))).toBe(
      "validation.job.quantity.requiredWhenDone",
    );
    expect(jobProgressSchema.parse({ status: "done", quantity: "80", baleCount: "80" })).toEqual({
      status: "done",
      quantity: 80,
      baleCount: 80,
    });
  });
  it("operators can't cancel", () => {
    expect(first(jobProgressSchema.safeParse({ status: "cancelled" }))).toBe(
      "validation.job.status.invalid",
    );
  });
});
