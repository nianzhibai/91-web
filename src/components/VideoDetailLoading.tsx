import { AppShell } from "./AppShell";
import { VideoRailSkeleton } from "./VideoRailSkeleton";

export function VideoDetailLoading({ isAdmin = false }: { isAdmin?: boolean }) {
  return (
    <AppShell mobileAutoHideNav navMode="compact">
      <div className="vd-page">
        <div className="vd-ambient" aria-hidden="true" />
        <div className="container vd-page__inner">
          <div
            className="vd-layout vd-skeleton"
            aria-busy="true"
            aria-label="视频详情加载中"
          >
            <div className="vd-main">
              <div className="vd-skeleton__player" />

              {/* A calm sketch rather than a replica: a bold title bar, one
               * metadata line, and the action buttons in their real shapes. */}
              <div className="vd-detail-panels" aria-hidden="true">
                <div className="vd-summary vd-skeleton__summary">
                  <div className="vd-header">
                    <span className="vd-header__title vd-skeleton__bone vd-skeleton__title" />
                    <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__meta" />
                  </div>
                  <div className="vd-actions vd-skeleton__actions">
                    <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__reactions">
                      <span className="vd-skeleton__bone vd-skeleton__reaction" />
                      <span className="vd-skeleton__bone vd-skeleton__reaction" />
                    </span>
                    <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__pill--share" />
                    {isAdmin && <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__pill--delete" />}
                  </div>
                </div>
              </div>
            </div>

            <VideoRailSkeleton />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
