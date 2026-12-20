import { memo, useRef, useState } from "react";
import { EyeIcon } from "@phosphor-icons/react/dist/csr/Eye";
import { ThumbsUpIcon } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { Link, useLocation } from "react-router";
import type { VideoItem } from "@/types";
import {
  prefetchVideoDetail,
  prefetchVideoRecommendations,
} from "@/data/videos";
import { useInViewport } from "@/lib/useInViewport";
import { useCardPreview } from "@/lib/useCardPreview";
import { useRouteActivity } from "@/lib/routeActivity";
import { preloadVideoDetailPage } from "@/lib/videoDetailRoute";
import { formatVideoDuration, formatViewCount } from "@/lib/format";
import { sourceKindFromLabel } from "@/lib/driveKinds";
import { isVideoReturnPath, routeToPath } from "@/lib/videoReturnPath";
import { createVideoDetailNavigationState } from "@/lib/videoListingBackground";
import { PreviewVideo } from "./PreviewVideo";
import { PreviewLoader } from "./PreviewLoader";
import { VideoThumbnail } from "./VideoThumbnail";

type Props = {
  video: VideoItem;
  showSourceBadge?: boolean;
  eager?: boolean;
  highPriority?: boolean;
};

export const VideoCard = memo(function VideoCard({
  video,
  showSourceBadge = true,
  eager = false,
  highPriority = false,
}: Props) {
  const [titlePressed, setTitlePressed] = useState(false);
  const badges = video.badges ?? [];
  const hasOriginalBadge = badges.some((badge) => badge === "91" || badge === "原创");
  const location = useLocation();
  const currentPath = routeToPath(location);
  const linkState = isVideoReturnPath(currentPath)
    ? createVideoDetailNavigationState(currentPath, location)
    : undefined;

  const rootRef = useRef<HTMLElement | null>(null);
  const routeActive = useRouteActivity();
  const inView = useInViewport(rootRef, { rootMargin: "0px" });
  const {
    previewEnabled, previewState, shouldRenderPreview, showPreviewLoader,
    videoRef, startPreview, stopPreview, handlePreviewPlay, finishPreviewLoader,
  } = useCardPreview({ id: video.id, src: video.previewSrc, inView, active: routeActive });

  function handlePointerEnter(event: React.PointerEvent<HTMLElement>) {
    preloadVideoDetailPage();
    if (event.pointerType === "touch") return;
    startPreview();
  }

  function handlePointerLeave(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;
    stopPreview();
  }

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;
    prepareDetailNavigation();
  }

  function handleTouchStart() {
    preloadVideoDetailPage();
    startPreview();
  }

  function prepareDetailNavigation() {
    preloadVideoDetailPage();
    void prefetchVideoDetail(video.id);
  }

  function prepareConfirmedDetailNavigation() {
    prepareDetailNavigation();
    void prefetchVideoRecommendations(video.id);
  }

  function handleDetailNavigation() {
    stopPreview();
    prepareConfirmedDetailNavigation();
  }

  return (
    <article
      ref={rootRef as React.RefObject<HTMLElement>}
      className="video-card"
      data-preview-enabled={previewEnabled}
    >
      <Link
        to={video.href}
        state={linkState}
        className="video-card__link"
        aria-label={video.title}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onTouchStart={handleTouchStart}
        onFocus={preloadVideoDetailPage}
        onClick={handleDetailNavigation}
      >
        <div className="thumb-frame">
          <VideoThumbnail
            src={video.thumbnail}
            eager={eager}
            highPriority={highPriority}
            backdrop
          />

          {previewEnabled && shouldRenderPreview && (
            <PreviewVideo
              ref={videoRef}
              src={video.previewSrc}
              state={previewState}
              onPlay={handlePreviewPlay}
              onEnded={stopPreview}
              onError={stopPreview}
            />
          )}

          {previewEnabled && shouldRenderPreview && showPreviewLoader && (
            <PreviewLoader onFinish={finishPreviewLoader} state={previewState} />
          )}

          {badges.length > 0 && (
            <div className="badge-row">
              {badges.map((badge) => (
                <span className="video-badge" data-badge={badge} key={badge}>
                  {badge}
                </span>
              ))}
            </div>
          )}

          {showSourceBadge && video.sourceLabel && (
            <span
              className={`source-badge${hasOriginalBadge ? " source-badge--stacked" : ""}`}
              data-kind={sourceKindFromLabel(video.sourceLabel)}
              title={`来源：${video.sourceLabel}`}
            >
              <span className="source-badge__label">{video.sourceLabel}</span>
            </span>
          )}

          <span className="duration">{formatVideoDuration(video.duration)}</span>
        </div>
      </Link>

      <div className="video-card__body">
        <Link
          to={video.href}
          state={linkState}
          className="video-card__title-link"
          data-pressed={titlePressed || undefined}
          onPointerEnter={preloadVideoDetailPage}
          onPointerDown={() => {
            setTitlePressed(true);
            prepareDetailNavigation();
          }}
          onPointerUp={() => setTitlePressed(false)}
          onPointerCancel={() => setTitlePressed(false)}
          onPointerLeave={() => setTitlePressed(false)}
          onFocus={preloadVideoDetailPage}
          onClick={handleDetailNavigation}
        >
          <h3 className="video-title" title={video.title}>
            {video.title}
          </h3>
        </Link>

        <div className="video-meta">
          <div className="video-meta__row">
            <span
              className="video-meta__views"
              aria-label={`${formatViewCount(video.views)} 次观看`}
            >
              <EyeIcon size={15} aria-hidden="true" className="video-meta__icon" />
              {formatViewCount(video.views)}
            </span>
            {(video.likes ?? 0) > 0 && (
              <span className="video-meta__reaction" aria-label={`赞 ${video.likes}`}>
                <ThumbsUpIcon size={15} aria-hidden="true" className="video-meta__icon" />
                {formatViewCount(video.likes ?? 0)}
              </span>
            )}
            <span className="video-meta__date" title={`添加于 ${video.publishedAt}`}>
              {video.publishedAt}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
});
