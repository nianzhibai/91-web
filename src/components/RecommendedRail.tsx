import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation } from "react-router";
import { Eye } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type {
  VideoCollectionItem,
  VideoCollectionSummary,
  VideoItem,
} from "@/types";
import { formatCount, formatVideoDuration } from "@/lib/format";
import { useInViewport } from "@/lib/useInViewport";
import { useCardPreview } from "@/lib/useCardPreview";
import { useLazyVideoCollection } from "@/lib/useLazyVideoCollection";
import { resolveVideoReturnPath, routeToPath } from "@/lib/videoReturnPath";
import {
  continueVideoDetailNavigationState,
  type VideoDetailNavigationState,
} from "@/lib/videoListingBackground";
import { PreviewVideo } from "./PreviewVideo";
import { PreviewLoader } from "./PreviewLoader";
import { VideoRailMobileHeading } from "./VideoRailMobileHeading";
import { VideoRailRowsSkeleton } from "./VideoRailSkeleton";
import { VideoThumbnail } from "./VideoThumbnail";

type Props = {
  videos: VideoItem[];
  videoId: string;
  collection?: VideoCollectionSummary;
  recommendationsLoading?: boolean;
  recommendationsError?: string;
  onRetryRecommendations?: () => void;
};

const COLLECTION_POSITION_MAX_FRAMES = 8;
const COLLECTION_POSITION_STABLE_FRAMES = 2;
const COLLECTION_POSITION_TOLERANCE_PX = 1;

/**
 * Moves one item toward the vertical center of its own scroll container.
 * Returns true only when no further movement is possible or necessary and the
 * item is actually visible. Repeating this across a few frames lets skipped
 * content-visibility rows settle without relying on a fixed timeout.
 */
function alignCollectionItem(
  list: HTMLUListElement,
  current: HTMLLIElement
): boolean {
  if (list.clientHeight <= 0) return false;

  const listRect = list.getBoundingClientRect();
  const currentRect = current.getBoundingClientRect();
  if (listRect.height <= 0 || currentRect.height <= 0) return false;

  const centerDelta =
    currentRect.top + currentRect.height / 2 -
    (listRect.top + listRect.height / 2);
  const previousScrollTop = list.scrollTop;
  const maxScrollTop = Math.max(0, list.scrollHeight - list.clientHeight);
  const nextScrollTop = Math.min(
    maxScrollTop,
    Math.max(0, previousScrollTop + centerDelta)
  );

  if (
    Math.abs(nextScrollTop - previousScrollTop) >
    COLLECTION_POSITION_TOLERANCE_PX
  ) {
    list.scrollTop = nextScrollTop;
    return false;
  }

  return (
    currentRect.bottom >
      listRect.top + COLLECTION_POSITION_TOLERANCE_PX &&
    currentRect.top <
      listRect.bottom - COLLECTION_POSITION_TOLERANCE_PX
  );
}

type RailView = "recommended" | "collection";

/**
 * 详情页右侧 / 移动端下方的视频列表。桌面端始终使用推荐 / 合集标签栏，
 * 合集可用时允许切换；移动端保持单标题推荐列表，合集由专用底部浮窗负责。
 *
 * 不直接复用 VideoCard：那个组件结构是上下两段（缩略图 + 标题/meta），而这里需要
 * 左右横排的紧凑布局，覆盖样式会很乱。推荐项继续复用同一套预览基础设施。
 */
export function RecommendedRail({
  videos,
  videoId,
  collection,
  recommendationsLoading = false,
  recommendationsError = "",
  onRetryRecommendations,
}: Props) {
  const hasRecommendations = Array.isArray(videos) && videos.length > 0;
  const recommendationPanelAvailable =
    recommendationsLoading || hasRecommendations || !!recommendationsError;
  const hasCollection = !!collection && collection.total > 1;
  const [activeView, setActiveView] = useState<RailView>(() =>
    recommendationPanelAvailable ? "recommended" : "collection"
  );
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 769px)").matches
      : false
  );
  const [collectionLoadStartedFor, setCollectionLoadStartedFor] = useState<
    string | null
  >(() => (!recommendationPanelAvailable && hasCollection ? videoId : null));
  const collectionViewActive =
    desktop && hasCollection && activeView === "collection";
  const collectionLoadEnabled =
    collectionViewActive ||
    (desktop && hasCollection && collectionLoadStartedFor === videoId);
  const { data, error, retry } = useLazyVideoCollection(
    videoId,
    collectionLoadEnabled,
    { includePreview: true }
  );
  const tabGroupId = useId();
  const collectionListRef = useRef<HTMLUListElement | null>(null);
  const currentCollectionItemRef = useRef<HTMLLIElement | null>(null);
  const location = useLocation();
  const locationState = location.state as { from?: unknown } | null;
  const returnPath =
    typeof locationState?.from === "string"
      ? resolveVideoReturnPath(locationState.from)
      : resolveVideoReturnPath(routeToPath(location));
  const detailNavigationState = useMemo(
    () => continueVideoDetailNavigationState(returnPath, location.state),
    [location.state, returnPath]
  );
  const recommendedTabId = `${tabGroupId}-recommended-tab`;
  const collectionTabId = `${tabGroupId}-collection-tab`;
  const recommendedPanelId = `${tabGroupId}-recommended-panel`;
  const collectionPanelId = `${tabGroupId}-collection-panel`;

  useEffect(() => {
    if (!hasCollection && activeView === "collection") {
      setActiveView("recommended");
    } else if (
      activeView === "recommended" &&
      !recommendationPanelAvailable &&
      hasCollection
    ) {
      setActiveView("collection");
    }
  }, [activeView, hasCollection, recommendationPanelAvailable]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 769px)");
    const handleChange = () => {
      setDesktop(media.matches);
      if (!media.matches && recommendationPanelAvailable) {
        setActiveView("recommended");
      }
    };
    handleChange();
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [recommendationPanelAvailable]);

  useEffect(() => {
    if (
      !collectionViewActive ||
      !data ||
      data.items.length === 0
    ) {
      return;
    }
    let frame = 0;
    let attempts = 0;
    let stableFrames = 0;

    const positionCurrentItem = () => {
      const list = collectionListRef.current;
      const current = currentCollectionItemRef.current;
      attempts += 1;
      stableFrames =
        list && current && alignCollectionItem(list, current)
          ? stableFrames + 1
          : 0;

      if (
        attempts < COLLECTION_POSITION_MAX_FRAMES &&
        stableFrames < COLLECTION_POSITION_STABLE_FRAMES
      ) {
        frame = window.requestAnimationFrame(positionCurrentItem);
      }
    };

    frame = window.requestAnimationFrame(positionCurrentItem);
    return () => window.cancelAnimationFrame(frame);
  }, [collectionViewActive, data, videoId]);

  function selectView(nextView: RailView) {
    if (nextView === "recommended" && !recommendationPanelAvailable) return;
    if (nextView === "collection" && !hasCollection) return;
    if (nextView === activeView) return;
    if (nextView === "collection") {
      setCollectionLoadStartedFor(videoId);
    }
    setActiveView(nextView);
  }

  const showCollection = hasCollection && activeView === "collection";
  const recommendedItems = useMemo(
    () =>
      videos.map((video) => (
        <RecommendedItem
          key={video.id}
          video={video}
          active={!showCollection}
          navigationState={detailNavigationState}
        />
      )),
    [detailNavigationState, showCollection, videos]
  );
  const collectionItems = useMemo(
    () =>
      data?.items.map((video) => {
        const current = video.id === videoId;
        return (
          <RecommendedItem
            key={video.id}
            ref={current ? currentCollectionItemRef : undefined}
            video={video}
            current={current}
            active={showCollection && desktop}
            navigationState={detailNavigationState}
            variant="collection"
          />
        );
      }),
    [data, desktop, detailNavigationState, showCollection, videoId]
  );

  if (!recommendationPanelAvailable && !hasCollection) return null;

  return (
    <aside
      className={`vd-rail${
        recommendationPanelAvailable ? "" : " vd-rail--collection-only"
      }`}
      aria-label="视频推荐与相关合集"
    >
      <div className="content-tabs vd-rail__tabs">
        <TabList
          role="tablist"
          size="sm"
          aria-label="视频列表"
          value={activeView}
          onChange={(next) => selectView(next as RailView)}
        >
          <Tab
            id={recommendedTabId}
            value="recommended"
            label="推荐视频"
            panelId={recommendedPanelId}
            aria-disabled={!recommendationPanelAvailable || undefined}
            className="content-tabs__tab vd-rail__tab"
          />
          <Tab
            id={collectionTabId}
            value="collection"
            label="相关合集"
            panelId={collectionPanelId}
            aria-disabled={!hasCollection || undefined}
            className="content-tabs__tab vd-rail__tab"
          />
        </TabList>
      </div>

      <VideoRailMobileHeading />

      <div
        id={recommendedPanelId}
        className="vd-rail__tabpanel vd-rail__tabpanel--recommended"
        role="tabpanel"
        aria-labelledby={recommendedTabId}
        hidden={showCollection}
      >
        {recommendationsLoading && !hasRecommendations ? (
          <VideoRailRowsSkeleton label="正在加载推荐视频" />
        ) : recommendationsError && !hasRecommendations ? (
          <div className="vd-rail__state" role="alert">
            <span>{recommendationsError}</span>
            {onRetryRecommendations && (
              <Button variant="secondary" size="sm" label="重新加载" onClick={onRetryRecommendations} />
            )}
          </div>
        ) : (
          <ul className="vd-rail__list">{recommendedItems}</ul>
        )}
      </div>

      {hasCollection && (
        <div
          id={collectionPanelId}
          className="vd-rail__tabpanel vd-rail__tabpanel--collection"
          role="tabpanel"
          aria-labelledby={collectionTabId}
          hidden={!showCollection}
        >
          {!data && !error ? (
            <VideoRailRowsSkeleton />
          ) : error && !data ? (
            <div className="vd-rail__state" role="alert">
              <span>{error}</span>
              <Button variant="secondary" size="sm" label="重新加载" onClick={retry} />
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="vd-rail__state" role="status">
              当前合集暂无视频
            </div>
          ) : (
            <ul
              ref={collectionListRef}
              className="vd-rail__list vd-rail__collection-list"
              aria-label={`${data.name}，共 ${data.total} 个视频`}
            >
              {collectionItems}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}

type RailItemProps = {
  video: VideoItem | VideoCollectionItem;
  navigationState: VideoDetailNavigationState;
  current?: boolean;
  active: boolean;
  variant?: "recommended" | "collection";
};

const RecommendedItem = memo(
  forwardRef<HTMLLIElement, RailItemProps>(RecommendedItemContent)
);
RecommendedItem.displayName = "RecommendedItem";

function RecommendedItemContent(
  {
    video,
    navigationState,
    current = false,
    active,
    variant = "recommended",
  }: RailItemProps,
  forwardedRef: React.ForwardedRef<HTMLLIElement>
) {
  const [titleClicked, setTitleClicked] = useState(false);
  const [thumbnailActivated, setThumbnailActivated] = useState(
    variant !== "collection"
  );

  const rootRef = useRef<HTMLLIElement | null>(null);
  const inView = useInViewport(rootRef);
  const {
    previewEnabled, previewState, shouldRenderPreview, showPreviewLoader,
    videoRef, startPreview, stopPreview, handlePreviewPlay, finishPreviewLoader,
    touchPreviewHandlers,
  } = useCardPreview({ id: video.id, src: video.previewSrc, inView, active });
  const setRootRef = useCallback(
    (node: HTMLLIElement | null) => {
      rootRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  // 合集可能包含大量视频。浏览器原生 lazy 阈值较大，仍可能一次请求几十张图；
  // 先等卡片进入共享视口观察范围，再创建图片资源，并在首次激活后保留它。
  useEffect(() => {
    if (inView) setThumbnailActivated(true);
  }, [inView]);

  // Wait for a confirmed click so touching or scrolling over a title has no
  // feedback. Clear it even when this is the current video and navigation stops.
  useEffect(() => {
    if (!titleClicked) return;
    const timeout = window.setTimeout(() => setTitleClicked(false), 180);
    return () => window.clearTimeout(timeout);
  }, [titleClicked]);

  function handlePointerEnter(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch") startPreview();
  }

  function handlePointerLeave(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch") stopPreview();
  }

  const author = "author" in video ? video.author : "";

  return (
    <li
      ref={setRootRef}
      data-preview-enabled={previewEnabled}
      className={`vd-rail__item${
        variant === "collection" ? " vd-rail__collection-item" : ""
      }`}
    >
      <Link
        to={video.href}
        state={navigationState}
        className="vd-rail__link"
        data-title-clicked={titleClicked || undefined}
        aria-current={current ? "page" : undefined}
        onClick={(event) => {
          stopPreview();
          if (current) event.preventDefault();
        }}
      >
        <div
          className="vd-rail__thumb"
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          onTouchStart={touchPreviewHandlers.onTouchStart}
          onTouchMove={touchPreviewHandlers.onTouchMove}
          onTouchEnd={touchPreviewHandlers.onTouchEnd}
          onTouchCancel={touchPreviewHandlers.onTouchCancel}
        >
          <VideoThumbnail
            src={video.thumbnail}
            enabled={thumbnailActivated}
          />
          {previewEnabled && shouldRenderPreview && video.previewSrc && (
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
            <PreviewLoader onFinish={finishPreviewLoader} />
          )}
          {video.duration && (
            <span className="vd-rail__duration">{formatVideoDuration(video.duration)}</span>
          )}
          {current && (
            <span className="vd-rail__current">当前视频</span>
          )}
        </div>
        <div className="vd-rail__body">
          <h3
            className="vd-rail__title"
            title={video.title}
            onClick={() => setTitleClicked(true)}
          >
            {video.title}
          </h3>
          <div className="vd-rail__meta">
            {author && <span className="vd-rail__author">{author}</span>}
            {variant === "collection" ? (
              <span className="vd-rail__views">
                <Eye size={12} aria-hidden="true" />
                {formatCount(video.views)} 观看
              </span>
            ) : (
              <span>{formatCount(video.views)} 观看</span>
            )}
            {video.publishedAt && <span>{video.publishedAt}</span>}
          </div>
        </div>
      </Link>
    </li>
  );
}
