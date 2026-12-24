import { useCallback, useState } from "react";

/** Videos whose picture failed to load this visit: hidden wherever they show. */
const broken = new Set<string>();

/**
 * A tile hides itself, and the grid cell around it (see `[data-broken]` in styles.css), once its
 * picture fails: on error, or already failed by the time the page came alive.
 */
export function useBrokenThumb(id: string) {
  const [isBroken, setBroken] = useState(() => broken.has(id));
  const fail = useCallback(() => {
    broken.add(id);
    setBroken(true);
  }, [id]);
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth === 0 && img.currentSrc) fail();
    },
    [fail],
  );
  return { isBroken, imgProps: { ref, onError: fail } };
}
