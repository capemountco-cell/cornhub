/**
 * The full videos For You has already shown on this device (the last few hundred), so a new visit
 * brings new ones instead of the same videos again.
 */
const KEY = "xtube:foryou-shown";
const KEEP = 800;

export function shownFull(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function markShownFull(id: string): void {
  try {
    const ids = (JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]).filter((x) => x !== id);
    ids.push(id);
    localStorage.setItem(KEY, JSON.stringify(ids.slice(-KEEP)));
  } catch {
    // Private mode or full storage: nothing is remembered.
  }
}
