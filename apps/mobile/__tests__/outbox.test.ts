import { DbError } from "@agrifleet/db";
import { Outbox, type KeyValueStore, type OutboxEntry } from "@/lib/outbox";

const mockCreateJob = jest.fn();
const mockCreateFuel = jest.fn();
const mockCreateMaintenance = jest.fn();
jest.mock("@agrifleet/db", () => {
  const actual = jest.requireActual("@agrifleet/db");
  return {
    ...actual,
    createJob: (...a: unknown[]) => mockCreateJob(...a),
    createFuel: (...a: unknown[]) => mockCreateFuel(...a),
    createMaintenance: (...a: unknown[]) => mockCreateMaintenance(...a),
  };
});

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  async getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  async setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  async removeItem(k: string) {
    this.data.delete(k);
  }
}

const ORG = "11111111-1111-4111-8111-111111111111";
const values = (n: number): OutboxEntry["values"] => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  clientCreatedAt: "2026-11-02T06:00:00.000Z",
  machineId: "22222222-2222-4222-8222-222222222222",
  farmerName: `Farmer ${n}`,
  quantity: "2",
  status: "done",
  workDate: "2026-11-02",
});
const client = {} as never;

beforeEach(() => {
  mockCreateJob.mockReset();
  mockCreateFuel.mockReset();
  mockCreateMaintenance.mockReset();
});

test("keeps entries per user and syncs them, removing only confirmed ones", async () => {
  const store = new MemoryStore();
  const a = new Outbox(store, "user-a");
  await a.add(ORG, values(1));
  await a.add(ORG, values(2));
  expect(await new Outbox(store, "user-b").list()).toHaveLength(0);

  mockCreateJob.mockResolvedValueOnce({}).mockRejectedValueOnce(new DbError("network"));
  expect(await a.sync(client)).toEqual({ synced: 1, waiting: 1, failed: 0 });
  const left = await a.list(ORG);
  expect(left.map((e) => e.id)).toEqual([values(2).id]);
  expect(left[0]?.attempts).toBe(1);
});

test("stops after the first network error and retries later", async () => {
  const a = new Outbox(new MemoryStore(), "u");
  await a.add(ORG, values(1));
  await a.add(ORG, values(2));
  mockCreateJob.mockRejectedValue(new DbError("network"));
  expect(await a.sync(client)).toEqual({ synced: 0, waiting: 2, failed: 0 });
  expect(mockCreateJob).toHaveBeenCalledTimes(1);

  mockCreateJob.mockReset().mockResolvedValue({});
  expect(await a.sync(client)).toEqual({ synced: 2, waiting: 0, failed: 0 });
  expect(await a.list()).toHaveLength(0);
});

test("a rejected entry stays visible with its reason and isn't retried", async () => {
  const a = new Outbox(new MemoryStore(), "u");
  await a.add(ORG, values(1));
  mockCreateJob.mockRejectedValue(new DbError("forbidden"));
  expect(await a.sync(client)).toEqual({ synced: 0, waiting: 0, failed: 1 });
  const [e] = await a.list();
  expect(e).toMatchObject({ state: "failed", error: "errors.forbidden" });
  await a.sync(client);
  expect(mockCreateJob).toHaveBeenCalledTimes(1);
  await a.remove(values(1).id);
  expect(await a.list()).toHaveLength(0);
});

test("field errors are shown as the reason", async () => {
  const a = new Outbox(new MemoryStore(), "u");
  await a.add(ORG, values(1));
  mockCreateJob.mockRejectedValue(
    new DbError("invalid_input", { fieldErrors: { unitId: "validation.job.unit.required" } }),
  );
  await a.sync(client);
  expect((await a.list())[0]?.error).toBe("validation.job.unit.required");
});

test("concurrent adds are not lost", async () => {
  const a = new Outbox(new MemoryStore(), "u");
  await Promise.all([1, 2, 3, 4, 5].map((n) => a.add(ORG, values(n))));
  expect(await a.list()).toHaveLength(5);
});

test("adding the same entry twice keeps one", async () => {
  const a = new Outbox(new MemoryStore(), "u");
  await a.add(ORG, values(1));
  await a.add(ORG, values(1));
  expect(await a.list()).toHaveLength(1);
});

test("diesel and breakdown entries go to their own tables; old entries count as jobs", async () => {
  const store = new MemoryStore();
  const a = new Outbox(store, "u");
  const fuel = {
    id: "00000000-0000-4000-8000-0000000000f1",
    clientCreatedAt: "2026-11-02T06:00:00.000Z",
    machineId: "m",
    filledOn: "2026-11-02",
    litres: "40",
  };
  const breakdown = {
    id: "00000000-0000-4000-8000-0000000000b1",
    clientCreatedAt: "2026-11-02T06:00:00.000Z",
    machineId: "m",
    reportedOn: "2026-11-02",
    description: "Knotter",
  };
  await a.add(ORG, fuel, "fuel");
  await a.add(ORG, breakdown, "breakdown");
  // An entry saved by the previous app version (no kind).
  const raw = JSON.parse((await store.getItem("af_outbox_u")) ?? "[]") as object[];
  raw.push({ id: values(9).id, orgId: ORG, values: values(9), state: "pending", attempts: 0 });
  await store.setItem("af_outbox_u", JSON.stringify(raw));

  mockCreateFuel.mockResolvedValue({});
  mockCreateMaintenance.mockResolvedValue({});
  mockCreateJob.mockResolvedValue({});
  expect(await a.sync(client)).toEqual({ synced: 3, waiting: 0, failed: 0 });
  expect(mockCreateFuel).toHaveBeenCalledWith(client, ORG, fuel);
  expect(mockCreateMaintenance).toHaveBeenCalledWith(client, ORG, breakdown);
  expect(mockCreateJob).toHaveBeenCalledWith(client, ORG, values(9));
});
