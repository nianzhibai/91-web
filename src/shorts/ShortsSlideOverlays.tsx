import { EyeSlashIcon } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { FastForwardIcon } from "@phosphor-icons/react/dist/csr/FastForward";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { ThumbsUpIcon } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import type { PlaybackState } from "@/lib/videoSource";
import { selectPlaybackMode } from "@/lib/videoSource";

export type ShortsPlaybackFailure =
  | "media-error"
  | "play-rejected"
  | "loop-restart";

export function ShortsLoadingSpinner({ size }: { size: number }) {
  return (
    <span
      className="shorts-slide__loading-spinner"
      style={{
        "--shorts-spinner-size": `${size}px`,
      } as React.CSSProperties}
      aria-hidden="true"
    />
  );
}

type ShortsSlideOverlaysProps = {
  isActive: boolean;
  shouldLoad: boolean;
  paused: boolean;
  isBuffering: boolean;
  scrubbing: boolean;
  isMarkedHidden: boolean;
  fastActive: boolean;
  keyboardFastPlayback: boolean;
  playbackFailure: ShortsPlaybackFailure | null;
  sourceState: PlaybackState | null;
  sourceMessage: string | null;
  getVideoElement: () => HTMLVideoElement | null;
  onPlaybackRetry: (e: React.MouseEvent<HTMLButtonElement>) => void;
  likeBurst: { key: number; x: number; y: number } | null;
};

export function ShortsSlideOverlays({
  isActive,
  shouldLoad,
  paused,
  isBuffering,
  scrubbing,
  isMarkedHidden,
  fastActive,
  keyboardFastPlayback,
  playbackFailure,
  sourceState,
  sourceMessage,
  getVideoElement,
  onPlaybackRetry,
  likeBurst,
}: ShortsSlideOverlaysProps) {
  return (
    <>
      {(fastActive || keyboardFastPlayback) && (
        <div className="shorts-slide__rate-hint" aria-hidden="true">
          <FastForwardIcon size={13} weight="fill" aria-hidden="true" />
          <span>2 倍速</span>
        </div>
      )}

      {paused &&
        !sourceState?.processing &&
        !playbackFailure &&
        isActive &&
        !scrubbing &&
        !isMarkedHidden && (
        <div className="shorts-slide__paused" aria-hidden="true">
          <span className="shorts-slide__paused-icon">
            <PlayIcon size={22} weight="fill" aria-hidden="true" />
          </span>
        </div>
      )}

      {isBuffering &&
        !sourceState?.processing &&
        !playbackFailure &&
        isActive &&
        shouldLoad &&
        !isMarkedHidden && (
        <div className="shorts-slide__buffering" aria-hidden="true">
          <ShortsLoadingSpinner size={30} />
        </div>
      )}

      {sourceState?.processing && isActive && shouldLoad && !isMarkedHidden && (
        <div className="shorts-slide__processing" role="status" aria-live="polite">
          <ShortsLoadingSpinner size={30} />
          <span>{sourceState.notice || "视频正在转码，完成后将自动播放"}</span>
        </div>
      )}

      {playbackFailure && isActive && !isMarkedHidden && (
        <div
          className="shorts-slide__playback-error"
          role="alert"
          data-playback-failure={playbackFailure}
          onClick={(e) => e.stopPropagation()}
        >
          <WarningCircleIcon size={28} aria-hidden="true" />
          <div className="shorts-slide__playback-error-title">播放失败</div>
          {sourceMessage && (
            <div className="shorts-slide__playback-error-message">{sourceMessage}</div>
          )}
          <button
            type="button"
            className="shorts-slide__playback-retry"
            onClick={onPlaybackRetry}
          >
            重试播放
          </button>
          {sourceState?.error?.recoveryModes.map((mode) => (
            <button
              key={mode}
              type="button"
              className="shorts-slide__playback-retry"
              onClick={() => {
                const video = getVideoElement();
                if (video) selectPlaybackMode(video, mode);
              }}
            >
              {mode === "original" ? "尝试原画播放" : "切换兼容播放"}
            </button>
          ))}
        </div>
      )}

      {isMarkedHidden && (
        <div className="shorts-slide__hidden-overlay" onClick={(e) => e.stopPropagation()}>
          <EyeSlashIcon size={38} weight="fill" style={{ color: "#ff4060" }} aria-hidden="true" />
          <div className="shorts-slide__hidden-title">已隐藏该视频</div>
        </div>
      )}

      {likeBurst && (
        <div
          key={likeBurst.key}
          className="shorts-slide__like-burst"
          style={{ left: likeBurst.x, top: likeBurst.y }}
          aria-hidden="true"
        >
          <ThumbsUpIcon size={80} weight="fill" aria-hidden="true" />
        </div>
      )}
    </>
  );
}
