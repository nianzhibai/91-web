import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { createShortsTelemetry } from "@91/client/shorts";
import { reportShortsEvents, type ShortsWatchEventInput } from "@/data/videos";

export type PlaybackTelemetryCallbacks = {
  markPresented: () => void;
  onTimeUpdate: (currentTimeSec: number, durationSec?: number, playing?: boolean) => void;
  onPause: () => void;
};

export type UsePlaybackTelemetryOptions = {
  /** Event origin (`"shorts"` by default on the server, or `"detail"` for the video detail page). */
  source?: ShortsWatchEventInput["source"];
  /**
   * Optional monotonic sequence generator sampled when each presented clip
   * finalizes into the collector queue, delivered back to `onEventsFlushed`
   * in batch order so consumers can order batched flushes against live events.
   */
  nextEventSequence?: () => number;
  onEventsFlushed?: (
    events: readonly ShortsWatchEventInput[],
    finalizedSequences: readonly (number | undefined)[]
  ) => void;
  send?: (
    events: ShortsWatchEventInput[],
    options: { keepalive: boolean }
  ) => Promise<unknown> | void;
};

/** Returns a positive finite media duration in seconds, falling back when metadata is missing. */
export function readPositiveDuration(
  duration: number,
  fallback?: number
): number | undefined {
  if (Number.isFinite(duration) && duration > 0) return duration;
  if (fallback !== undefined && Number.isFinite(fallback) && fallback > 0) {
    return fallback;
  }
  return undefined;
}

/**
 * Owns one playback watch telemetry collector per page lifecycle.
 *
 * - Created inside `useLayoutEffect` so React StrictMode's dev unmount/remount
 *   cycle always gets a live collector (never a permanently disposed ref), and
 *   so parent `useLayoutEffect` `activate()` runs before passive (`useEffect`)
 *   playback listeners and feed prefetch effects.
 * - Used on Shorts (all tabs) and VideoDetailPage (`source: "detail"`) so real
 *   playback feeds the account recommendation profile and current seen cycle.
 * - Pauses and flushes queued events when backgrounded, finalizes on `pagehide`
 *   or unmount, and re-activates the current video when restored from bfcache.
 */
export function usePlaybackTelemetry(options: UsePlaybackTelemetryOptions = {}) {
  const source = options.source;
  const telemetryRef = useRef<ReturnType<typeof createShortsTelemetry> | null>(null);
  const inFlightRef = useRef<Set<Promise<void>>>(new Set());
  const lastActivatedRef = useRef<{ videoId: string; durationSeconds?: number } | null>(null);
  const activeVideoIdRef = useRef("");
  const activePresentedRef = useRef(false);
  const pendingFinalizedSeqsRef = useRef<Array<number | undefined>>([]);
  const nextEventSequenceRef = useRef(options.nextEventSequence);
  nextEventSequenceRef.current = options.nextEventSequence;
  const onEventsFlushedRef = useRef(options.onEventsFlushed);
  onEventsFlushedRef.current = options.onEventsFlushed;
  const sendRef = useRef(options.send);
  sendRef.current = options.send;

  const recordFinalizeIfPresented = useCallback(() => {
    if (activeVideoIdRef.current && activePresentedRef.current) {
      pendingFinalizedSeqsRef.current.push(nextEventSequenceRef.current?.());
    }
    activeVideoIdRef.current = "";
    activePresentedRef.current = false;
  }, []);

  useLayoutEffect(() => {
    const inFlight = inFlightRef.current;
    activeVideoIdRef.current = "";
    activePresentedRef.current = false;
    pendingFinalizedSeqsRef.current = [];
    const collector = createShortsTelemetry({
      source,
      send: (events, sendOptions) => {
        const finalizedSequences = pendingFinalizedSeqsRef.current.splice(
          0,
          events.length
        );
        onEventsFlushedRef.current?.(events, finalizedSequences);
        const transport = sendRef.current ?? reportShortsEvents;
        const result = transport(events, { keepalive: sendOptions.keepalive });
        if (result && typeof (result as Promise<unknown>).then === "function") {
          const tracked: Promise<void> = Promise.resolve(result)
            .then(() => undefined, () => undefined)
            .finally(() => {
              inFlight.delete(tracked);
            });
          inFlight.add(tracked);
          return tracked;
        }
        return result;
      },
    });
    telemetryRef.current = collector;

    const handleVisibilityChange = () => {
      if (!document.hidden) return;
      collector.onPause();
      collector.flush({ keepalive: true });
    };
    const handlePageHide = () => {
      recordFinalizeIfPresented();
      collector.flush({ keepalive: true, finalizeCurrent: true });
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      const last = lastActivatedRef.current;
      if (last?.videoId) {
        if (activeVideoIdRef.current !== last.videoId) {
          recordFinalizeIfPresented();
          activeVideoIdRef.current = last.videoId;
        }
        collector.activate(last.videoId, last.durationSeconds);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      recordFinalizeIfPresented();
      collector.dispose();
      pendingFinalizedSeqsRef.current = [];
      if (telemetryRef.current === collector) {
        telemetryRef.current = null;
      }
    };
  }, [recordFinalizeIfPresented, source]);

  const activate = useCallback(
    (videoId: string, durationSeconds?: number) => {
      const trimmed = videoId.trim();
      lastActivatedRef.current = trimmed ? { videoId: trimmed, durationSeconds } : null;
      const collector = telemetryRef.current;
      if (!collector) return;
      if (activeVideoIdRef.current !== trimmed) {
        recordFinalizeIfPresented();
        activeVideoIdRef.current = trimmed;
      }
      collector.activate(trimmed, durationSeconds);
    },
    [recordFinalizeIfPresented]
  );

  const flush = useCallback(
    (opts?: {
      keepalive?: boolean;
      finalizeCurrent?: boolean;
      maxWaitMs?: number;
      signal?: AbortSignal;
    }): Promise<void> => {
      if (opts?.finalizeCurrent) {
        recordFinalizeIfPresented();
      }
      telemetryRef.current?.flush(opts);
      const pending = [...inFlightRef.current];
      if (pending.length === 0) return Promise.resolve();
      const settled = Promise.all(pending).then(() => undefined);
      const maxWaitMs = opts?.maxWaitMs;
      const signal = opts?.signal;
      if ((maxWaitMs === undefined || maxWaitMs <= 0) && !signal) {
        return settled;
      }
      if (signal?.aborted) return Promise.resolve();
      return new Promise<void>((resolve) => {
        let done = false;
        let timer: ReturnType<typeof globalThis.setTimeout> | null = null;
        const finish = () => {
          if (done) return;
          done = true;
          if (timer !== null) {
            globalThis.clearTimeout(timer);
            timer = null;
          }
          signal?.removeEventListener("abort", finish);
          resolve();
        };
        if (maxWaitMs !== undefined && maxWaitMs > 0) {
          timer = globalThis.setTimeout(finish, maxWaitMs);
        }
        signal?.addEventListener("abort", finish, { once: true });
        void settled.then(finish);
      });
    },
    [recordFinalizeIfPresented]
  );

  const callbacks = useMemo<PlaybackTelemetryCallbacks>(
    () => ({
      markPresented: () => {
        if (activeVideoIdRef.current) {
          activePresentedRef.current = true;
        }
        telemetryRef.current?.markPresented();
      },
      onTimeUpdate: (currentTimeSec, durationSec, playing = true) => {
        if (
          activeVideoIdRef.current &&
          Number.isFinite(currentTimeSec) &&
          currentTimeSec >= 0
        ) {
          activePresentedRef.current = true;
        }
        telemetryRef.current?.onTimeUpdate(currentTimeSec, durationSec, playing);
      },
      onPause: () => {
        telemetryRef.current?.onPause();
      },
    }),
    []
  );

  return {
    activate,
    flush,
    callbacks,
  };
}
