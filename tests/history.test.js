import { describe, it, expect, beforeEach } from "vitest";
import { loadHistory, addToHistory, clearHistory, HISTORY_KEY, HISTORY_LIMIT } from "../src/lib/history.js";

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

let store;
beforeEach(() => {
  store = fakeStorage();
});

const entry = (n) => ({ id: `id${n}`, at: new Date(2026, 11, 22, 10, n).toISOString(), text: `message ${n}`, score: 90, verdictKey: "high", verdictLabel: "High risk" });

describe("history", () => {
  it("starts empty", () => {
    expect(loadHistory(store)).toEqual([]);
  });

  it("saves a checked message", () => {
    addToHistory(entry(1), store);
    const list = loadHistory(store);
    expect(list).toHaveLength(1);
    expect(list[0].text).toBe("message 1");
  });

  it("puts the newest message first", () => {
    addToHistory(entry(1), store);
    addToHistory(entry(2), store);
    expect(loadHistory(store).map((e) => e.text)).toEqual(["message 2", "message 1"]);
  });

  it("keeps only the newest entries", () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i += 1) addToHistory(entry(i), store);
    expect(loadHistory(store)).toHaveLength(HISTORY_LIMIT);
  });

  it("clears everything", () => {
    addToHistory(entry(1), store);
    clearHistory(store);
    expect(loadHistory(store)).toEqual([]);
    expect(store._map.has(HISTORY_KEY)).toBe(false);
  });

  it("survives broken stored data", () => {
    store.setItem(HISTORY_KEY, "{not json");
    expect(loadHistory(store)).toEqual([]);
  });
});
