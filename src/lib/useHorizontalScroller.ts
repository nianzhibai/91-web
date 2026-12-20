import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type HorizontalOverflow = { start: boolean; end: boolean };

/** Fraction of the visible width moved by one arrow press. */
const PAGE_FRACTION = 0.7;
const LINE_HEIGHT_PX = 16;

function readOverflow(el: HTMLElement): HorizontalOverflow {
  const maxScroll = el.scrollWidth - el.clientWidth;
  return {
    start: el.scrollLeft > 1,
    end: maxScroll - el.scrollLeft > 1,
  };
}

/** The scroller's CSS `scroll-padding-inline` decides how far a revealed item stays from each edge. */
function revealInsets(el: HTMLElement) {
  const style = getComputedStyle(el);
  return {
    start: parseFloat(style.scrollPaddingInlineStart) || 0,
    end: parseFloat(style.scrollPaddingInlineEnd) || 0,
  };
}

function prefersSmoothScroll() {
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Horizontal scroll strip helper: tracks which edges have hidden content,
 * maps vertical wheel input to horizontal scrolling, pages by arrow buttons,
 * and keeps the active item (matched by `activeSelector`) in view.
 */
export function useHorizontalScroller<T extends HTMLElement>({
  activeSelector,
  revealKey,
  revealOnResize = false,
}: {
  activeSelector: string;
  /** Changing this value re-reveals the active item. */
  revealKey: unknown;
  /** Keep the selection visible when adjacent controls or viewport size change. */
  revealOnResize?: boolean;
}) {
  const ref = useRef<T>(null);
  const revealedRef = useRef(false);
  const [overflow, setOverflow] = useState<HorizontalOverflow>({ start: false, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = readOverflow(el);
    setOverflow((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  const revealActive = useCallback((animate: boolean) => {
    const el = ref.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>(activeSelector);
    if (!active || el.scrollWidth <= el.clientWidth) return;

    const firstReveal = !revealedRef.current;
    revealedRef.current = true;
    const elRect = el.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const itemStart = el.scrollLeft + activeRect.left - elRect.left;
    const itemEnd = itemStart + activeRect.width;
    const inset = revealInsets(el);

    let left: number | null = null;
    if (itemStart - inset.start < el.scrollLeft) {
      left = itemStart - inset.start;
    } else if (itemEnd + inset.end > el.scrollLeft + el.clientWidth) {
      left = itemEnd + inset.end - el.clientWidth;
    }
    if (left === null) return;
    el.scrollTo({
      left: Math.max(0, left),
      behavior: animate && !firstReveal && prefersSmoothScroll() ? "smooth" : "auto",
    });
  }, [activeSelector]);

  useLayoutEffect(() => {
    revealActive(true);
  }, [revealActive, revealKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    update();
    el.addEventListener("scroll", update, { passive: true });

    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (revealOnResize) revealActive(false);
      update();
    });
    resizeObserver?.observe(el);
    const mutationObserver = new MutationObserver(update);
    mutationObserver.observe(el, { childList: true });

    // Plain mouse wheels only emit vertical deltas; scroll the strip instead of
    // the page while it can still move in that direction.
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const delta = event.deltaMode === 1 ? event.deltaY * LINE_HEIGHT_PX : event.deltaY;
      const maxScroll = el.scrollWidth - el.clientWidth;
      const canMove = delta < 0 ? el.scrollLeft > 0 : el.scrollLeft < maxScroll - 1;
      if (maxScroll <= 0 || !canMove) return;
      event.preventDefault();
      el.scrollLeft += delta;
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      el.removeEventListener("scroll", update);
      el.removeEventListener("wheel", onWheel);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [revealActive, revealOnResize, update]);

  const scrollByPage = useCallback((direction: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({
      left: direction * el.clientWidth * PAGE_FRACTION,
      behavior: prefersSmoothScroll() ? "smooth" : "auto",
    });
  }, []);

  return { ref, overflow, scrollByPage };
}
