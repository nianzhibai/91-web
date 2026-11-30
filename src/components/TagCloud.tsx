import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@astryxdesign/core/Button";
import {
  fetchTags,
  readCachedTags,
  subscribeTagsCache,
  type TagItem,
} from "@/data/videos";
import { withListingNavigation } from "@/lib/listingSearchParams";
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
  const containerRef = useRef<HTMLElement | null>(null);
  const revealedRef = useRef(false);
  const currentTags = cachedTags ?? tags;
  const visibleTags = useMemo(
    () => currentTags.filter((tag) => typeof tag.count !== "number" || tag.count > 0),
    [currentTags]
  );

  // On phones the tags form one swipe row. Center the active tag in it: at
  // once when the row first renders, smoothly when the selection changes.
  // A wrapping row (wide screens) has nothing to scroll.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const firstReveal = !revealedRef.current;
    revealedRef.current = true;
    const active = container.querySelector<HTMLElement>(".tag-cloud__link.is-active");
    if (!active || container.scrollWidth <= container.clientWidth) return;

    const containerRect = container.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const left =
      container.scrollLeft +
      activeRect.left -
      containerRect.left -
      (containerRect.width - activeRect.width) / 2;
    const smooth =
      !firstReveal &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  }, [activeTag, visibleTags, status]);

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
  if (status === "ready" && visibleTags.length === 0) return null;

  const failed = status === "error" && visibleTags.length === 0;

  const buildTagHref = (label: string) => {
    const nextTag = activeTag === label ? null : label;
    const next = withListingNavigation(params, { tag: nextTag, page: 1 });
    const query = next.toString();
    return query ? `${linkBasePath}?${query}` : linkBasePath;
  };

  const renderTag = (tag: TagItem) => (
    <Link
      key={tag.id}
      to={buildTagHref(tag.label)}
      className={`tag-cloud__link${activeTag === tag.label ? " is-active" : ""}`}
      aria-current={activeTag === tag.label ? "true" : undefined}
      onClick={onTagSelect}
    >
      {tag.label}
    </Link>
  );

  return (
    <nav
      ref={containerRef}
      className="tag-cloud-container"
      aria-label="热门标签"
    >
      {failed ? (
        <div className="tag-cloud__error" role="status">
          <span>标签加载失败</span>
          <Button
            label="重新加载"
            variant="ghost"
            size="sm"
            className="tag-cloud__retry"
            onClick={() => setRetryVersion((current) => current + 1)}
          />
        </div>
      ) : (
        visibleTags.map(renderTag)
      )}
    </nav>
  );
});
