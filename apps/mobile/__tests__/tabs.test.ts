import { translator } from "@agrifleet/i18n";
import { planTabs } from "@/lib/tabs";

const t = translator("en");

test("operator gets five field tabs and no More", () => {
  expect(planTabs("operator", t).visible).toEqual([
    "dashboard",
    "jobs",
    "machines",
    "fuel",
    "maintenance",
  ]);
});

test("owner gets four tabs plus More", () => {
  expect(planTabs("owner", t).visible).toEqual(["dashboard", "jobs", "machines", "fuel", "more"]);
});

test("accountant never sees maintenance in the bar", () => {
  expect(planTabs("accountant", t).visible).not.toContain("maintenance");
});

test("labels are translated", () => {
  expect(planTabs("operator", translator("hi")).labels.fuel).toBe("डीज़ल");
});
