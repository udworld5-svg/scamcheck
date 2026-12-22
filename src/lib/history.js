// Checked messages live only in this browser's localStorage.

export const HISTORY_KEY = "scamcheck.history.v1";
export const HISTORY_LIMIT = 30;

function storageOf(storage) {
  return storage || (typeof localStorage !== "undefined" ? localStorage : null);
}

export function loadHistory(storage) {
  const store = storageOf(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.text === "string") : [];
  } catch {
    return [];
  }
}

export function addToHistory(entry, storage) {
  const store = storageOf(storage);
  if (!store) return [];
  const list = loadHistory(store).filter((e) => !(e.text === entry.text && e.at === entry.at));
  const next = [{ ...entry }, ...list].slice(0, HISTORY_LIMIT);
  try {
    store.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: the app still works, history is just not kept.
  }
  return next;
}

export function clearHistory(storage) {
  const store = storageOf(storage);
  if (!store) return [];
  try {
    store.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}
