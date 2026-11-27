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

              <div className="vd-detail-panels" aria-hidden="true">
                {/* Each bone mirrors the shape of the element it stands in for:
                 * pills for pill controls, glyph-height bars for text. */}
                <div className="vd-summary vd-skeleton__summary">
                  <div className="vd-header">
                    <span className="vd-header__title vd-skeleton__bone vd-skeleton__title" />
                    <div className="vd-meta vd-skeleton__meta">
                      <span className="vd-skeleton__bone vd-skeleton__chip" />
                      <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__text--date" />
                      <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__text--views" />
                    </div>
                  </div>
                  <div className="vd-actions vd-skeleton__actions">
                    <span className="vd-skeleton__reactions">
                      <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__pill--like" />
                      <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__pill--dislike" />
                    </span>
                    <span className="vd-skeleton__bone vd-skeleton__pill vd-skeleton__pill--share" />
                    {isAdmin && <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__delete" />}
                  </div>
                </div>

                <div className="vd-info vd-skeleton__info">
                  <div className="vd-info__tags">
                    <div className="vd-info__section-head">
                      <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__section-title" />
                      {isAdmin && <span className="vd-skeleton__bone vd-skeleton__text vd-skeleton__tag-edit" />}
                    </div>
                    <div className="vd-info__tags-list vd-skeleton__tag-row">
                      <span className="vd-skeleton__bone vd-skeleton__tag" />
                      <span className="vd-skeleton__bone vd-skeleton__tag" />
                      <span className="vd-skeleton__bone vd-skeleton__tag" />
                    </div>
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
