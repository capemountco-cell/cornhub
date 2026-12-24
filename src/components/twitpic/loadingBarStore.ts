import { useEffect } from "react";

/* Who holds the top loading bar on (see LoadingBar). */
let holds = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Keeps the bar running while `busy`. */
export function useLoadingBar(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    holds++;
    emit();
    return () => {
      holds--;
      emit();
    };
  }, [busy]);
}

/** Whether anything holds the bar on. */
export const busyNow = () => holds > 0;
