import { Plus } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { useAdminFloatingActionSpace } from "./useAdminFloatingActionSpace";

const CRAWLER_LIST_SKELETON_COUNT = 3;

export function CrawlerListSkeleton() {
  return (
    <div
      className="admin-crawler-table admin-crawler-table--skeleton admin-skeleton-deferred"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">正在加载爬虫列表</span>
      {Array.from({ length: CRAWLER_LIST_SKELETON_COUNT }, (_, index) => (
        <Skeleton
          key={index}
          className="admin-crawler-card-skeleton"
          height={72}
          radius={3}
          index={index}
        />
      ))}
    </div>
  );
}

export function CrawlersPageLoading() {
  const floatingActionPageRef = useAdminFloatingActionSpace<HTMLElement>();

  return (
    <section
      ref={floatingActionPageRef}
      className="admin-page admin-page--with-floating-actions admin-crawlers-page"
    >
      <div className="admin-crawler-console">
        <div className="admin-card admin-crawler-list" aria-busy="true">
          <CrawlerListSkeleton />
        </div>
      </div>

      <Button
        data-admin-floating-actions
        variant="primary"
        elevation="med"
        className="admin-create-fab"
        icon={<Plus size={16} aria-hidden="true" />}
        label="添加爬虫"
        isDisabled
      />
    </section>
  );
}
