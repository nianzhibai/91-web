import { memo } from "react";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import type { HomeFeedKey } from "@/lib/listingSearchParams";

type Props = {
  feed: HomeFeedKey;
  onChange: (feed: HomeFeedKey) => void;
};

const HOME_FEED_TABS: { key: HomeFeedKey; label: string }[] = [
  { key: "recommend", label: "随机推荐" },
  { key: "latest", label: "最新视频" },
];

export const HomeFeedTabs = memo(function HomeFeedTabs({ feed, onChange }: Props) {
  return (
    <div className="content-tabs home-feed-tabs" aria-label="首页视频">
      <TabList
        value={feed}
        onChange={(next) => onChange(next as HomeFeedKey)}
        size="sm"
        role="tablist"
        aria-label="首页视频"
      >
        {HOME_FEED_TABS.map((tab) => (
          <Tab key={tab.key} value={tab.key} label={tab.label} />
        ))}
      </TabList>
    </div>
  );
});

export { HOME_FEED_TABS };
