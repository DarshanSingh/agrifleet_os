import { describe, expect, it } from "vitest";
import { paymentSchema } from "./payment";

const C = "33333333-3333-4333-8333-333333333333";
const first = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error?.issues[0]?.message;

describe("paymentSchema", () => {
  it("parses a UPI payment", () => {
    expect(
      paymentSchema.parse({
        customerId: C,
        receivedOn: "2026-11-02",
        amount: "1,700",
        mode: "upi",
        reference: " 4521 ",
      }),
    ).toEqual({
      customerId: C,
      receivedOn: "2026-11-02",
      amount: 170000,
      mode: "upi",
      reference: "4521",
    });
  });
  it("needs a customer or job and an amount", () => {
    expect(first(paymentSchema.safeParse({ receivedOn: "2026-11-02", amount: "10" }))).toBe(
      "validation.payment.customer.required",
    );
    expect(
      first(paymentSchema.safeParse({ customerId: C, receivedOn: "2026-11-02", amount: "0" })),
    ).toBe("validation.payment.amount.invalid");
  });
  it("udhaar is not a way of receiving money", () => {
    expect(
      first(
        paymentSchema.safeParse({
          customerId: C,
          receivedOn: "2026-11-02",
          amount: "1",
          mode: "credit",
        }),
      ),
    ).toBe("validation.expense.mode.invalid");
  });
});
