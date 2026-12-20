import { type MouseEvent } from "react";
import { Link } from "react-router";
import { CalendarDotsIcon } from "@phosphor-icons/react/dist/csr/CalendarDots";
import { GearIcon } from "@phosphor-icons/react/dist/csr/Gear";
import { HouseIcon } from "@phosphor-icons/react/dist/csr/House";
import { ShuffleIcon } from "@phosphor-icons/react/dist/csr/Shuffle";
import { SparkleIcon } from "@phosphor-icons/react/dist/csr/Sparkle";
import { ThumbsUpIcon } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { BrandMark } from "@/components/BrandMark";
import { SHORTS_UI_FEED_TABS, type ShortsFeedMode } from "./shortsFeed";

const DESKTOP_FEED_TABS = [...SHORTS_UI_FEED_TABS].reverse();

function tabIconFor(mode: (typeof SHORTS_UI_FEED_TABS)[number]["key"]) {
  switch (mode) {
    case "recommend":
      return SparkleIcon;
    case "random":
      return ShuffleIcon;
    case "latest":
      return CalendarDotsIcon;
    case "liked":
      return ThumbsUpIcon;
  }
}

type NavigationProps = {
  isAdmin: boolean;
  mode: ShortsFeedMode;
  isDesktop: boolean;
  onModeChange: (mode: ShortsFeedMode, restoreFocus?: boolean) => void;
  onHomeClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  onRouteClick: (event: MouseEvent<HTMLAnchorElement>, destination: string) => void;
};

export function ShortsDesktopSidebar({
  isAdmin,
  mode,
  isDesktop,
  onModeChange,
  onHomeClick,
  onRouteClick,
}: NavigationProps) {
  const visibleTabs = isDesktop ? DESKTOP_FEED_TABS : SHORTS_UI_FEED_TABS;
  const hasSelectedTab = visibleTabs.some((tab) => tab.key === mode);
  return (
    <aside className="shorts-desktop-sidebar" aria-label="网站导航">
      <div className="shorts-desktop-brand">
        <BrandMark
          className="shorts-desktop-brand__logo"
          accent="var(--shorts-brand)"
          ink="var(--text-on-dark)"
        />
        <span className="shorts-desktop-brand__name">nine one</span>
      </div>
      <nav className="shorts-desktop-nav" aria-label="浏览视频">
        <div className="shorts-header__tabs" role="tablist" aria-label="短视频排序"
          aria-orientation={isDesktop ? "vertical" : "horizontal"}>
          {visibleTabs.map((tab, index, tabs) => {
            const Icon = tabIconFor(tab.key);
            return (
              <button key={tab.key} id={`shorts-tab-${tab.key}`} type="button" role="tab"
                className="shorts-header__tab" aria-selected={mode === tab.key}
                aria-controls="shorts-feed"
                tabIndex={mode === tab.key || (!hasSelectedTab && index === 0) ? 0 : -1}
                onClick={(event) => onModeChange(tab.key, event.detail === 0)}
                onKeyDown={(event) => {
                  let nextIndex: number;
                  switch (event.key) {
                    case "ArrowLeft": case "ArrowUp":
                      nextIndex = (index + tabs.length - 1) % tabs.length;
                      break;
                    case "ArrowRight": case "ArrowDown":
                      nextIndex = (index + 1) % tabs.length;
                      break;
                    case "Home": nextIndex = 0; break;
                    case "End": nextIndex = tabs.length - 1; break;
                    default: return;
                  }
                  event.preventDefault();
                  event.stopPropagation();
                  onModeChange(tabs[nextIndex].key, true);
                }}>
                <Icon className="shorts-desktop-tab-icon" size={21} aria-hidden="true" /><span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <div className="shorts-desktop-nav__divider" />
        <Link to="/" onClick={onHomeClick}><HouseIcon size={21} aria-hidden="true" /><span>首页</span></Link>
        {isAdmin && (
          <Link to="/admin" onClick={(event) => onRouteClick(event, "/admin")}>
            <GearIcon size={21} aria-hidden="true" /><span>后台</span>
          </Link>
        )}
      </nav>
      <div className="shorts-desktop-sidebar__footer">
        <p><span className="shorts-desktop-sidebar__slogan-lead">探索</span><span>精彩瞬间</span></p>
      </div>
    </aside>
  );
}

export function ShortsFullscreenExit({ onExit }: { onExit: () => void }) {
  return (
    <button type="button" className="shorts-fullscreen-exit" data-shorts-no-swipe=""
      aria-label="退出全屏" aria-keyshortcuts="H Escape"
      onClick={(event) => { event.stopPropagation(); onExit(); }}>
      <XIcon size={22} aria-hidden="true" />
    </button>
  );
}
