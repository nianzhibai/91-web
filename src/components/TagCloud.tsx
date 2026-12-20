import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowsClockwise";
import { CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  fetchTags,
  readCachedTags,
  subscribeTagsCache,
  type TagItem,
} from "@/data/videos";
import { withListingNavigation } from "@/lib/listingSearchParams";
import { useHorizontalScroller } from "@/lib/useHorizontalScroller";
import { useRouteActivity } from "@/lib/routeActivity";

type TagCloudStatus = "loading" | "ready" | "error";

type TagCloudProps = {
  linkBasePath?: string;
  onTagSelect?: () => void;
};

export const TagCloud = memo(function TagCloud({
  linkBasePath = "/list",
  onTagSelect,
}: TagCloudProps) {
  const [params] = useSearchParams();
  const activeTag = params.get("tag")?.trim() ?? "";
  const routeActive = useRouteActivity();
  const cachedTags = useSyncExternalStore(
    subscribeTagsCache,
    readCachedTags,
    readCachedTags
  );
  const hasLoadedRef = useRef(cachedTags !== null);
  const [tags, setTags] = useState<TagItem[]>(() => cachedTags ?? []);
  const [status, setStatus] = useState<TagCloudStatus>(
    () => (cachedTags === null ? "loading" : "ready")
  );
  const [retryVersion, setRetryVersion] = useState(0);
  const currentTags = cachedTags ?? tags;
  const visibleTags = useMemo(
    () => currentTags.filter((tag) => typeof tag.count !== "number" || tag.count > 0),
    [currentTags]
  );

  useEffect(() => {
    if (cachedTags !== null) {
      hasLoadedRef.current = true;
      setTags(cachedTags);
      setStatus("ready");
      return;
    }
    if (!routeActive) return;

    let active = true;
    if (!hasLoadedRef.current) {
      setStatus("loading");
    }
    fetchTags()
      .then((list) => {
        if (!active) return;
        hasLoadedRef.current = true;
        setTags(list);
        setStatus("ready");
      })
      .catch(() => {
        if (active && !hasLoadedRef.current) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [cachedTags, retryVersion, routeActive]);

  if (status === "loading") return null;
  if (status === "ready" && visibleTags.length === 0 && !activeTag) return null;

  const failed = status === "error" && visibleTags.length === 0;

  const buildTagHref = (label: string) => {
    const nextTag = activeTag === label ? null : label;
    const next = withListingNavigation(params, { tag: nextTag, page: 1 });
    const query = next.toString();
    return query ? `${linkBasePath}?${query}` : linkBasePath;
  };

  const renderTag = (label: string, key: string) => (
    <Link
      key={key}
      to={buildTagHref(label)}
      className={`tag-cloud__link${activeTag === label ? " is-active" : ""}`}
      aria-current={activeTag === label ? "true" : undefined}
      onClick={onTagSelect}
    >
      {label || "全部"}
    </Link>
  );

  return (
    <nav className="tag-cloud-container" aria-label="热门标签">
      {failed ? (
        <div className="tag-cloud__error" role="status">
          {activeTag && renderTag(activeTag, "current")}
          <span className={activeTag ? "sr-only" : undefined}>标签加载失败</span>
          <IconButton
            label="重新加载标签"
            tooltip="重新加载标签"
            icon={<ArrowsClockwiseIcon size={16} aria-hidden="true" />}
            variant="ghost"
            size="sm"
            className="tag-cloud__retry"
            onClick={() => setRetryVersion((current) => current + 1)}
          />
        </div>
      ) : (
        <TagStrip revealKey={`${activeTag}|${visibleTags.length}`}>
          {renderTag("", "all")}
          {activeTag && !visibleTags.some((tag) => tag.label === activeTag) &&
            renderTag(activeTag, "current")}
          {visibleTags.map((tag) => renderTag(tag.label, `tag:${tag.id}`))}
        </TagStrip>
      )}
    </nav>
  );
});

// Mount the scroller with its row so it can observe tags loaded asynchronously.
function TagStrip({ revealKey, children }: { revealKey: string; children: ReactNode }) {
  const { ref, overflow, scrollByPage } = useHorizontalScroller<HTMLDivElement>({
    activeSelector: ".tag-cloud__link.is-active",
    revealKey,
    revealOnResize: true,
  });

  return (
    <>
      {overflow.start && (
        <IconButton
          className="tag-cloud__arrow is-start"
          variant="ghost"
          size="sm"
          tabIndex={-1}
          label="向左滚动标签"
          icon={<CaretLeftIcon size={18} aria-hidden="true" />}
          onClick={() => scrollByPage(-1)}
        />
      )}
      <div
        ref={ref}
        className="tag-cloud__strip"
        data-overflow-start={overflow.start || undefined}
        data-overflow-end={overflow.end || undefined}
      >
        {children}
      </div>
      {overflow.end && (
        <IconButton
          className="tag-cloud__arrow is-end"
          variant="ghost"
          size="sm"
          tabIndex={-1}
          label="向右滚动标签"
          icon={<CaretRightIcon size={18} aria-hidden="true" />}
          onClick={() => scrollByPage(1)}
        />
      )}
    </>
  );
}
