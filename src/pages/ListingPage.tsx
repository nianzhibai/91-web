import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useLocation, useSearchParams } from "react-router";
import { AdminEmptyVisual } from "@/admin/AdminEmptyVisual";
import { AppShell } from "@/components/AppShell";
import { InfiniteFeedStatus } from "@/components/InfiniteFeedStatus";
import { ListingLoadError } from "@/components/ListingLoadError";
import { SectionHeader } from "@/components/SectionHeader";
import { TagCloud } from "@/components/TagCloud";
import { VideoGrid } from "@/components/VideoGrid";
import { VirtualVideoGrid } from "@/components/VirtualVideoGrid";
import { readLikedRevision, subscribeLikedVideos } from "@/data/videos";
import { likedFeedSource, listingFeedSource } from "@/lib/infiniteFeedSource";
import {
  readListingSort,
  normalizeListingSearchParams,
} from "@/lib/listingSearchParams";
import { MOBILE_VIDEO_PAGE_SIZE, useIsMobile } from "@/lib/responsive";
import { useRouteActivity } from "@/lib/routeActivity";
import { LIKED_VIDEOS_TITLE } from "@/lib/videoListingBackground";
import { useInfiniteListing } from "@/lib/useInfiniteListing";
import { SEARCH_NO_RESULTS_TEXT } from "@/lib/searchCopy";
import {
  useListingRestoreTarget,
  useListingScrollRestore,
} from "@/lib/useListingScrollRestore";

const DESKTOP_PAGE_SIZE = 20;

// 距列表尾部还有两行时就续下一批，滚动到底之前数据已经在路上。
const PREFETCH_ROWS = 2;

export default function ListingPage({ liked = false }: { liked?: boolean }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const routeActive = useRouteActivity();
  const keyword = params.get("q") ?? "";
  const tag = params.get("tag") ?? "";
  const sort = readListingSort(params);
  const isMobile = useIsMobile();
  const pageSize = isMobile ? MOBILE_VIDEO_PAGE_SIZE : DESKTOP_PAGE_SIZE;
  const revision = useSyncExternalStore(subscribeLikedVideos, () => liked ? readLikedRevision() : 0);
  const source = useMemo(
    () => liked
      ? likedFeedSource(pageSize, revision)
      : listingFeedSource({ q: keyword, tag, sort, pageSize }),
    [liked, revision, keyword, tag, sort, pageSize]
  );
  const queryKey = source.key;

  const restoreTarget = useListingRestoreTarget({
    historyKey: location.key,
    queryKey,
    pageSize,
  });
  const listing = useInfiniteListing(source, {
    pausePagination: !routeActive,
    restoreCount: restoreTarget.count,
    restoreFeedToken: restoreTarget.feedToken,
  });
  const { gridRef, gridSnapshot } = useListingScrollRestore({
    target: restoreTarget,
    queryKey,
    requestedCount: listing.requestedCount,
    feedToken: listing.feedToken,
    itemCount: listing.items.length,
    active: routeActive,
  });

  const items = listing.items;
  const hasContent = items.length > 0;
  const showSkeleton = listing.initialLoading && !hasContent;
  const showEmptyError = listing.failed && !hasContent;
  const showTailError = listing.failed && hasContent;
  const hasActiveSearch = !liked && keyword.trim().length > 0;
  const hasActiveFilter = hasActiveSearch || (!liked && tag.trim().length > 0);
  const eagerCount = isMobile ? 2 : 4;
  const previousQueryKeyRef = useRef(queryKey);

  useEffect(() => {
    document.title = liked ? LIKED_VIDEOS_TITLE : keyword
      ? `搜索 "${keyword}"`
      : tag
      ? `标签 ${tag}`
      : "视频列表";
  }, [liked, keyword, tag]);

  // 无限滚动只保留卡片网格，清理旧链接的页码和视图参数。
  useEffect(() => {
    if (!params.has("page") && !params.has("view")) return;
    setParams(normalizeListingSearchParams, { replace: true });
  }, [params, setParams]);

  // 换排序/换标签是一次全新的列表，回到顶部再开始累积。平滑滚动会被虚拟
  // 列表的行高补偿打断而停在半路，所以直接落到顶部。
  useEffect(() => {
    if (previousQueryKeyRef.current === queryKey) return;
    previousQueryKeyRef.current = queryKey;
    if (routeActive) window.scrollTo({ top: 0, behavior: "auto" });
  }, [queryKey, routeActive]);

  const { loadingMore } = listing;

  return (
    <AppShell searchLoading={listing.initialLoading}>
      <div className="container page-section listing-primary-section">
        {liked ? <SectionHeader title={LIKED_VIDEOS_TITLE} /> : <TagCloud />}

        {showSkeleton ? (
          <VideoGrid
            videos={[]}
            loading
            skeletonCount={pageSize}
          />
        ) : showEmptyError ? (
          <ListingLoadError
            hasContent={false}
            onRetry={listing.retry}
            emptyClassName="admin-empty-state admin-empty-state--plain listing-empty-state"
          />
        ) : !hasContent ? (
          <AdminEmptyVisual
            variant={hasActiveFilter ? "no-results" : "empty"}
            text={
              liked
                ? "还没有点赞的视频"
                : hasActiveSearch
                  ? SEARCH_NO_RESULTS_TEXT
                  : hasActiveFilter
                    ? "未查询到"
                    : "当前库中没有视频"
            }
            className="admin-empty-state admin-empty-state--plain listing-empty-state"
          />
        ) : (
          <>
            <VirtualVideoGrid
              videos={items}
              showSourceBadge={!liked}
              snapshotRef={gridRef}
              initialSnapshot={gridSnapshot}
              key={`${queryKey}:${listing.feedToken}`}
              eagerCount={eagerCount}
              highPriorityCount={1}
              hasMore={listing.hasMore}
              loadingMore={loadingMore}
              prefetchRows={PREFETCH_ROWS}
              tailContent={
                loadingMore ? <InfiniteFeedStatus /> : undefined
              }
              onLoadMore={listing.loadMore}
            />

            {showTailError && (
              <ListingLoadError hasContent onRetry={listing.retry} />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
