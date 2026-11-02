import { translator } from "@agrifleet/i18n";
import { render, screen } from "@testing-library/react-native";
import { MachineList } from "@/screens/machine-list";

// Icon fonts load asynchronously from assets; not needed to check the text.
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

const catalog = {
  categories: [{ id: "c1", code: "baler", name: null, active: true }],
  units: [
    { id: "u1", code: "bale", name: null, active: true },
    { id: "u2", code: null, name: "Killa", active: true },
  ],
};

const machine = {
  id: "m1",
  name: "Baler 1",
  categoryId: "c1",
  registrationNo: "HR56A1234",
  makeModel: null,
  yearOfPurchase: null,
  status: "in_repair" as const,
  defaultUnitId: "u1",
  defaultRatePaise: 4500,
  notes: null,
  createdAt: "2026-11-02T00:00:00Z",
  updatedAt: "2026-11-02T00:00:00Z",
};

test("shows translated type, unit, rate and status in Hindi", async () => {
  await render(
    <MachineList
      machines={[machine]}
      catalog={catalog}
      canManage={false}
      t={translator("hi")}
      locale="hi"
    />,
  );
  expect(screen.getByText("Baler 1")).toBeTruthy();
  expect(screen.getByText("बेलर · HR56A1234")).toBeTruthy();
  expect(screen.getByText("₹45 प्रति गांठ")).toBeTruthy();
  expect(screen.getByText("मरम्मत में")).toBeTruthy();
});

test("custom units show the owner's own name", async () => {
  await render(
    <MachineList
      machines={[{ ...machine, defaultUnitId: "u2", defaultRatePaise: 120050 }]}
      catalog={catalog}
      canManage
      t={translator("en")}
      locale="en"
    />,
  );
  expect(screen.getByText("₹1,200.50 per Killa")).toBeTruthy();
});

test("empty state tells operators who adds machines", async () => {
  await render(
    <MachineList
      machines={[]}
      catalog={catalog}
      canManage={false}
      t={translator("en")}
      locale="en"
    />,
  );
  expect(screen.getByText("Your manager hasn't added any machines yet.")).toBeTruthy();
});
