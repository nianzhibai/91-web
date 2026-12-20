import { DRIVE_KIND_META, sourceKindFromLabel } from "@/lib/driveKinds";
import { clamp } from "./mediaBuffer";
import {
  measureOffsetWithinSlide,
  readShortsSlideTopWithinTrack,
} from "./useShortsSwipePager";

export function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 识别云盘缩写名称 */
export function getDriveShortName(source: string): string {
  const kind = sourceKindFromLabel(source);
  if (kind) return DRIVE_KIND_META[kind].shortName;
  const s = source.toLowerCase();
  if (s.includes("spider") || s.includes("爬虫")) return "爬虫";
  return source.substring(0, 4);
}

export const SHORTS_COVER_MAX_ASPECT = 0.85;
export const SHORTS_COVER_MIN_VISIBLE_RATIO = 0.75;

/**
 * Decides whether a mobile shorts slide should fill the viewport with
 * `object-fit: cover` instead of letterboxing. Only applies to portrait media
 * in portrait mobile viewports when the resulting crop stays modest.
 */
export function shouldCoverShortsMedia(options: {
  isDesktop: boolean;
  mediaAspect: number | null;
  viewportAspect: number;
}): boolean {
  const { isDesktop, mediaAspect, viewportAspect } = options;
  if (isDesktop || mediaAspect === null) return false;
  if (!Number.isFinite(mediaAspect) || mediaAspect <= 0) return false;
  if (!Number.isFinite(viewportAspect) || viewportAspect <= 0) return false;
  if (mediaAspect > SHORTS_COVER_MAX_ASPECT || viewportAspect > SHORTS_COVER_MAX_ASPECT) {
    return false;
  }
  const visibleFraction = Math.min(
    mediaAspect / viewportAspect,
    viewportAspect / mediaAspect
  );
  return visibleFraction >= SHORTS_COVER_MIN_VISIBLE_RATIO;
}

export type ShortsTitleSegment = {
  text: string;
  isTag: boolean;
  nowrap: boolean;
};

const SHORTS_TITLE_TAG_PATTERN = /#[^\s#]+/g;
const SHORTS_TITLE_TAG_NOWRAP_MAX_LENGTH = 14;

/**
 * Splits a shorts title into plain text and inline `#tag` tokens so short tags
 * stay intact instead of breaking mid-word on narrow mobile viewports.
 */
export function tokenizeShortsTitle(title: string): ShortsTitleSegment[] {
  if (!title) return [];
  const segments: ShortsTitleSegment[] = [];
  let cursor = 0;
  for (const match of title.matchAll(SHORTS_TITLE_TAG_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({
        text: title.slice(cursor, start),
        isTag: false,
        nowrap: false,
      });
    }
    const token = match[0];
    segments.push({
      text: token,
      isTag: true,
      nowrap: token.length <= SHORTS_TITLE_TAG_NOWRAP_MAX_LENGTH,
    });
    cursor = start + token.length;
  }
  if (cursor < title.length) {
    segments.push({
      text: title.slice(cursor),
      isTag: false,
      nowrap: false,
    });
  }
  return segments;
}

export function getMediaErrorName(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    typeof error.name === "string"
  ) {
    return error.name;
  }
  return "UnknownError";
}

export function adjacentShortsSlide(
  slide: HTMLElement | null,
  direction: -1 | 1
): HTMLElement | null {
  let cursor =
    direction > 0 ? slide?.nextElementSibling : slide?.previousElementSibling;
  while (cursor) {
    if (cursor instanceof HTMLElement && "shortsSlide" in cursor.dataset) {
      return cursor;
    }
    cursor =
      direction > 0 ? cursor.nextElementSibling : cursor.previousElementSibling;
  }
  return null;
}

export function measureOffsetWithinActiveSlide(
  root: HTMLElement | null,
  track: HTMLElement | null,
  activeIndex: number,
  usesDocumentScroll: boolean
): number {
  if (!root) return 0;
  const slide = root.querySelector<HTMLElement>(
    `[data-shorts-slide][data-index="${activeIndex}"]`
  );
  if (!slide) return 0;
  return clamp(
    measureOffsetWithinSlide({
      scrollTop: usesDocumentScroll ? window.scrollY : root.scrollTop,
      slideTop: track
        ? readShortsSlideTopWithinTrack(slide, track)
        : slide.offsetTop,
      viewportHeight: usesDocumentScroll ? window.innerHeight : root.clientHeight,
    }),
    -100_000,
    100_000
  );
}
