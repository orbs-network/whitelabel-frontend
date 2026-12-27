import { useCallback, useEffect, useRef, useState } from "react";

type MarketScroller = HTMLElement | Window | null;

// Virtuoso's rendered range includes overscan. Only measured viewport rows are
// eligible for the picker's additional per-market public data requests.
export function useVisibleMarketKeys(): {
  scrollerRef: (scroller: MarketScroller) => void;
  rangeChanged: () => void;
  visibleKeys: readonly string[];
} {
  const [scroller, setScroller] = useState<MarketScroller>(null);
  const [visibleKeys, setVisibleKeys] = useState<readonly string[]>([]);
  const currentScroller = useRef<MarketScroller>(null);
  const scheduleMeasurement = useRef<() => void>(() => {});

  const scrollerRef = useCallback((next: MarketScroller) => {
    if (currentScroller.current === next) return;
    currentScroller.current = next;
    setScroller(next);
    setVisibleKeys((previous) => previous.length ? [] : previous);
  }, []);
  const rangeChanged = useCallback(() => scheduleMeasurement.current(), []);

  useEffect(() => {
    if (!scroller) return;
    const element = scroller instanceof HTMLElement ? scroller : undefined;
    const document = element?.ownerDocument ?? (scroller as Window).document;
    const view = document.defaultView ?? window;
    const root = element ?? document;
    let frame: number | null = null;
    let disposed = false;

    const measure = () => {
      frame = null;
      if (disposed || currentScroller.current !== scroller) return;
      const bounds = element?.getBoundingClientRect();
      const left = Math.max(0, bounds?.left ?? 0);
      const right = Math.min(view.innerWidth, bounds?.right ?? view.innerWidth);
      const bottom = Math.min(view.innerHeight, bounds?.bottom ?? view.innerHeight);
      const headerBottom = root.querySelector("thead")?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(0, bounds?.top ?? 0, headerBottom);
      const keys: string[] = [];
      if (right > left && bottom > top) {
        for (const row of root.querySelectorAll<HTMLTableRowElement>("tbody tr[data-market-key]")) {
          const key = row.dataset.marketKey;
          if (!key || row.hidden || row.getAttribute("aria-hidden") === "true") continue;
          const rect = row.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0 || rect.bottom <= top || rect.top >= bottom || rect.right <= left || rect.left >= right) continue;
          const style = view.getComputedStyle(row);
          if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") continue;
          keys.push(key);
        }
      }
      setVisibleKeys((previous) => previous.length === keys.length && previous.every((key, index) => key === keys[index])
        ? previous
        : keys);
    };
    const schedule = () => {
      if (!disposed && frame === null) frame = view.requestAnimationFrame(measure);
    };
    scheduleMeasurement.current = schedule;
    scroller.addEventListener("scroll", schedule, { passive: true });
    view.addEventListener("resize", schedule);
    const resizeObserver = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    resizeObserver?.observe(element ?? document.documentElement);
    const header = root.querySelector("thead");
    if (header) resizeObserver?.observe(header);
    const mutationObserver = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(schedule);
    mutationObserver?.observe(element ?? document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-market-key", "hidden", "aria-hidden", "style", "class"],
    });
    schedule();

    return () => {
      disposed = true;
      if (scheduleMeasurement.current === schedule) scheduleMeasurement.current = () => {};
      if (frame !== null) view.cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      view.removeEventListener("resize", schedule);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [scroller]);

  return { scrollerRef, rangeChanged, visibleKeys };
}
