import { describe, expect, it } from "vitest";
import { machineReport, operatorReport, paiseToRupeesCsv, toCsv, whatsAppUrl } from "./reports";

const jobs = [
  { machineId: "m1", operatorId: "o1", unitId: "acre", quantity: 2.5, amountPaise: 300000 },
  { machineId: "m1", operatorId: "o1", unitId: "acre", quantity: 1.25, amountPaise: 150000 },
  { machineId: "m2", operatorId: null, unitId: "bale", quantity: 120, amountPaise: 540000 },
];
const fuel = [
  { machineId: "m1", operatorId: "o1", litres: 40, amountPaise: 360000 },
  { machineId: "m2", operatorId: "o2", litres: 10.5, amountPaise: null },
];

describe("machineReport", () => {
  it("adds up work and costs per machine", () => {
    const [m1, m2] = machineReport(["m1", "m2"], {
      jobs,
      fuel,
      repairs: [{ machineId: "m1", costPaise: 250000 }],
      expenses: [
        { machineId: "m1", amountPaise: 50000 },
        { machineId: null, amountPaise: 99999 },
      ],
    });
    expect(m1).toMatchObject({
      jobsDone: 2,
      quantity: { acre: 3.75 },
      workPaise: 450000,
      litres: 40,
      profitPaise: -210000,
    });
    expect(m2).toMatchObject({
      jobsDone: 1,
      quantity: { bale: 120 },
      litres: 10.5,
      dieselPaise: 0,
      profitPaise: 540000,
    });
  });
});

describe("operatorReport", () => {
  it("groups work and diesel by operator, unassigned as null", () => {
    const rows = operatorReport({ jobs, fuel });
    expect(rows.find((r) => r.operatorId === "o1")).toMatchObject({
      jobsDone: 2,
      workPaise: 450000,
      litres: 40,
    });
    expect(rows.find((r) => r.operatorId === null)).toMatchObject({
      jobsDone: 1,
      quantity: { bale: 120 },
    });
    expect(rows.find((r) => r.operatorId === "o2")).toMatchObject({ jobsDone: 0, litres: 10.5 });
  });
});

describe("toCsv", () => {
  it("quotes, escapes, adds a BOM and neutralises formulas", () => {
    expect(
      toCsv([
        ["Name", "Amount"],
        ['Ram "Lal", Sathan', 12],
        ["=HYPERLINK(1)", null],
        ["-5", -5],
      ]),
    ).toBe('﻿Name,Amount\r\n"Ram ""Lal"", Sathan",12\r\n"\'=HYPERLINK(1)",\r\n"\'-5",-5\r\n');
  });
  it("formats rupees for CSV", () => {
    expect(paiseToRupeesCsv(120050)).toBe("1200.50");
    expect(paiseToRupeesCsv(-5)).toBe("-0.05");
    expect(paiseToRupeesCsv(null)).toBeNull();
  });
});

describe("whatsAppUrl", () => {
  it("opens a chat with the number and message", () => {
    expect(whatsAppUrl("+919812345678", "Baaki ₹1,700")).toBe(
      "https://wa.me/919812345678?text=Baaki%20%E2%82%B91%2C700",
    );
    expect(whatsAppUrl(null, "hi")).toBe("https://wa.me/?text=hi");
  });
});
