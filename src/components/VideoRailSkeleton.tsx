import { Tab, TabList } from "@astryxdesign/core/TabList";
import { VideoRailMobileHeading } from "./VideoRailMobileHeading";

const ignoreTabChange = () => {};

export function VideoRailSkeleton() {
  return (
    <aside className="vd-rail" aria-label="视频列表加载中" aria-busy="true">
      {/* The same TabList as RecommendedRail, so the labels keep their exact
       * position when the loaded rail replaces this placeholder. */}
      <div
        className="content-tabs vd-rail__tabs vd-rail__tabs--loading"
        aria-hidden="true"
        inert
      >
        <TabList size="sm" role="tablist" aria-label="视频列表" value="recommended" onChange={ignoreTabChange}>
          <Tab value="recommended" label="推荐视频" className="content-tabs__tab vd-rail__tab" />
          <Tab value="collection" label="相关合集" className="content-tabs__tab vd-rail__tab" />
        </TabList>
      </div>
      <VideoRailMobileHeading />
      <VideoRailRowsSkeleton label="正在加载视频列表" />
    </aside>
  );
}

export function VideoRailRowsSkeleton({
  label = "正在加载相关合集",
}: {
  label?: string;
}) {
  return (
    <div
      className="vd-rail__collection-loading"
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="vd-rail__loading-row" aria-hidden="true">
          <span className="vd-skeleton__bone vd-rail__loading-thumb" />
          <span className="vd-rail__loading-body">
            <span className="vd-skeleton__bone vd-rail__loading-title" />
            <span className="vd-skeleton__bone vd-rail__loading-meta" />
          </span>
        </div>
      ))}
    </div>
  );
}
