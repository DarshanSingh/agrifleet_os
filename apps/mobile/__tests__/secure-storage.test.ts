import * as SecureStore from "expo-secure-store";
import { CHUNK_SIZE, secureStorage } from "@/lib/secure-storage";

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

beforeEach(() => store.clear());

test("round-trips a session larger than one SecureStore value", async () => {
  const big = "x".repeat(CHUNK_SIZE * 2 + 17);
  await secureStorage.setItem("sb-abc-auth-token", big);
  expect(await secureStorage.getItem("sb-abc-auth-token")).toBe(big);
  expect(store.get("sb-abc-auth-token")).toBe("3");
});

test("removes every chunk", async () => {
  await secureStorage.setItem("k", "y".repeat(CHUNK_SIZE + 1));
  await secureStorage.removeItem("k");
  expect([...store.keys()]).toEqual([]);
});

test("a shorter value replaces a longer one without stale chunks", async () => {
  await secureStorage.setItem("k", "a".repeat(CHUNK_SIZE * 3));
  await secureStorage.setItem("k", "short");
  expect(await secureStorage.getItem("k")).toBe("short");
  expect(store.has("k.1")).toBe(false);
});

test("a missing chunk reads as signed out, not as a corrupted token", async () => {
  await secureStorage.setItem("k", "a".repeat(CHUNK_SIZE * 2));
  store.delete("k.1");
  expect(await secureStorage.getItem("k")).toBeNull();
});

test("sanitises keys to SecureStore's allowed characters", async () => {
  await secureStorage.setItem("sb:weird/key", "v");
  expect(store.has("sb_weird_key")).toBe(true);
});
