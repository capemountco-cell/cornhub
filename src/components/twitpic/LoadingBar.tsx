import { useIsFetching } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { busyNow, subscribe } from "./loadingBarStore";

/**
 * A thin red bar along the header's bottom line (the top of the screen on a page without one, such
 * as For You), while a page, a search or a video loads (nothing covers the video meanwhile): it shows after 150 ms (instant pages show
 * none), creeps toward the end, shoots to 100% when ready and fades. `useLoadingBar` holds it on.
 */
export function LoadingBar() {
  const routing = useRouterState({ select: (s) => s.isLoading || s.status === "pending" });
  const searching = useIsFetching({
    predicate: (q) =>
      (q.queryKey[0] === "search" || q.queryKey[0] === "search-full") &&
      q.state.status === "pending",
  });
  const held = useSyncExternalStore(subscribe, busyNow, () => false);
  const busy = routing || searching > 0 || held;
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState(false);
  const widthRef = useRef(0);
  widthRef.current = width;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Where the header's line is: the bottom of its row of logo and buttons, not of the header box
  // (the home page's header box runs on past it, a fade over the page). Measured again as the bar
  // runs, since it starts while the last page (maybe with another header) is still showing.
  const [top, setTop] = useState(0);
  const place = () => {
    const row = document.querySelector("header[data-header] [data-header-row]");
    const bottom = row?.getBoundingClientRect().bottom ?? 0;
    setTop(bottom > 0 ? Math.max(0, Math.round(bottom) - 1) : 0);
  };

  useEffect(() => {
    const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (busy) {
      later(() => {
        place();
        setShown(true);
        setWidth(20);
      }, 150);
      const tick = setInterval(() => {
        place();
        setWidth((w) => (w <= 0 ? w : w + (90 - w) * 0.08));
      }, 200);
      return () => clearInterval(tick);
    }
    if (widthRef.current <= 0) return;
    setWidth(100);
    later(() => setShown(false), 250);
    later(() => setWidth(0), 500);
    return undefined;
  }, [busy]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 z-[80] h-[3px] overflow-hidden"
      style={{ top }}
    >
      <div
        className="h-full rounded-r-full bg-primary shadow-[0_0_10px_var(--primary),0_0_4px_var(--primary)]"
        style={{
          width: `${width}%`,
          opacity: shown ? 1 : 0,
          transition:
            width === 0 ? "none" : "width 300ms cubic-bezier(.2,.7,.3,1), opacity 200ms ease-out",
        }}
      />
    </div>
  );
}
