import { useEffect, useLayoutEffect, useState } from "react";
import { virtualGridColumns } from "@/lib/virtualGrid";

/**
 * Media queries shared by components and their CSS. Each must stay identical
 * to the matching `@media` rule so script and stylesheet switch together.
 */
/** One-column video grid (`video-card.css`). */
export const SINGLE_COLUMN_GRID_QUERY = "(max-width: 767px)";
/** Three-column video grid (`video-card.css`). */
export const TABLET_GRID_QUERY = "(max-width: 991px)";
/** Five-column video grid (`video-card.css`). */
export const WIDE_GRID_QUERY = "(min-width: 1680px)";
/** Bottom navigation and mobile-only sheets (`navigation.css`, `admin.css`). */
export const MOBILE_NAV_QUERY = "(max-width: 768px)";
/** Narrow mobile layout (`admin.css` compact pagination, `video-player.css`). */
export const COMPACT_MOBILE_QUERY = "(max-width: 640px)";
/** Icon-only video detail actions (`video-detail.css` phone block). */
export const COMPACT_VIDEO_ACTIONS_QUERY = "(max-width: 480px)";

export const MOBILE_VIDEO_PAGE_SIZE = 14;

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const handleChange = () => setMatches(media.matches);
    handleChange();
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [query]);

  return matches;
}

/** True while the video grid shows a single column; drives batch and eager sizes. */
export function useIsMobile(): boolean {
  return useMediaQuery(SINGLE_COLUMN_GRID_QUERY);
}

export function readResponsiveGridColumns(): number {
  if (typeof window === "undefined") return 4;
  return virtualGridColumns({
    mobile: window.matchMedia(SINGLE_COLUMN_GRID_QUERY).matches,
    tablet: window.matchMedia(TABLET_GRID_QUERY).matches,
    wide: window.matchMedia(WIDE_GRID_QUERY).matches,
  });
}

export function useResponsiveGridColumns(active = true): number {
  const [columns, setColumns] = useState(readResponsiveGridColumns);

  useLayoutEffect(() => {
    if (!active) return;
    const mobile = window.matchMedia(SINGLE_COLUMN_GRID_QUERY);
    const tablet = window.matchMedia(TABLET_GRID_QUERY);
    const wide = window.matchMedia(WIDE_GRID_QUERY);
    const update = () => setColumns(readResponsiveGridColumns());
    mobile.addEventListener("change", update);
    tablet.addEventListener("change", update);
    wide.addEventListener("change", update);
    // Catch viewport changes that happened while the listing was inactive.
    update();
    return () => {
      mobile.removeEventListener("change", update);
      tablet.removeEventListener("change", update);
      wide.removeEventListener("change", update);
    };
  }, [active]);

  return columns;
}
