import { translator } from "@agrifleet/i18n";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { JobRow } from "@/screens/job-row";

const job = {
  id: "j1",
  customerId: null,
  farmerName: "Balwan",
  farmerPhone: null,
  village: "Pillukhera",
  machineId: "m1",
  operatorId: "u1",
  unitId: "u-bale",
  quantity: 120,
  ratePaise: 4500,
  amountPaise: 540000,
  baleCount: 120,
  status: "done" as const,
  workDate: "2026-11-02",
  startedAt: null,
  completedAt: null,
  notes: null,
  clientCreatedAt: null,
  createdBy: "u1",
  createdAt: "2026-11-02T06:00:00Z",
};
const machines = [
  {
    id: "m1",
    name: "Baler 1",
    categoryId: "c",
    registrationNo: null,
    makeModel: null,
    yearOfPurchase: null,
    status: "active" as const,
    defaultUnitId: "u-bale",
    defaultRatePaise: 4500,
    notes: null,
    createdAt: "",
    updatedAt: "",
  },
];
const units = [{ id: "u-bale", code: "bale", name: null, active: true }];

test("shows farmer, machine, quantity and status in Hindi, and is tappable", async () => {
  const onPress = jest.fn();
  await render(
    <JobRow
      job={job}
      machines={machines}
      units={units}
      t={translator("hi")}
      locale="hi"
      onPress={onPress}
    />,
  );
  expect(screen.getByText("120 गांठ")).toBeTruthy();
  expect(screen.getByText("पूरा")).toBeTruthy();
  expect(screen.getByText(/Baler 1/)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button"));
  expect(onPress).toHaveBeenCalled();
});

test("a retired/removed machine doesn't break the row", async () => {
  await render(
    <JobRow
      job={{ ...job, quantity: null, status: "booked" }}
      machines={[]}
      units={[]}
      t={translator("en")}
      locale="en"
    />,
  );
  expect(screen.getByText(/Machine removed/)).toBeTruthy();
  expect(screen.getByText("Booked")).toBeTruthy();
});
