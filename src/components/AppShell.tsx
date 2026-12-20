import { ReactNode, useEffect, useState } from "react";
import { IconContext } from "@phosphor-icons/react/dist/lib/context";
import { MainNav } from "./MainNav";
import { Footer } from "./Footer";
import { BackToTop } from "./BackToTop";
import { MOBILE_NAV_QUERY } from "@/lib/responsive";
import {
  pageScrollEventTarget,
  readPageScrollTop,
  usePageScrollRoot,
} from "@/lib/pageScroll";
import { useRouteActivity } from "@/lib/routeActivity";

type Props = {
  children: ReactNode;
  mobileAutoHideNav?: boolean;
  /** Drives the header search progress line while a result set is loading. */
  searchLoading?: boolean;
};

// Limit the icon defaults to the public shell, including its portaled overlays.
const PUBLIC_ICON_DEFAULTS = { weight: "bold", "aria-hidden": true } as const;

const SCROLL_DELTA_THRESHOLD = 6;
const HIDE_AFTER_SCROLL_Y = 56;

export function AppShell({
  children,
  mobileAutoHideNav = false,
  searchLoading = false,
}: Props) {
  const scrollRootRef = usePageScrollRoot();
  const routeActive = useRouteActivity();
  const [mobileNavHidden, setMobileNavHidden] = useState(false);
  const [backToTopVisible, setBackToTopVisible] = useState(false);

  useEffect(() => {
    if (!routeActive) return;
    if (!mobileAutoHideNav) {
      setMobileNavHidden(false);
      return;
    }

    const mediaQuery = window.matchMedia(MOBILE_NAV_QUERY);
    const scrollTarget = pageScrollEventTarget(scrollRootRef);
    if (!scrollTarget) return;
    let lastScrollY = Math.max(readPageScrollTop(scrollRootRef), 0);
    let ticking = false;

    const showNav = () => setMobileNavHidden(false);

    const updateNavVisibility = () => {
      ticking = false;
      const currentScrollY = Math.max(readPageScrollTop(scrollRootRef), 0);

      if (!mediaQuery.matches || currentScrollY <= 0) {
        showNav();
        lastScrollY = currentScrollY;
        return;
      }

      const delta = currentScrollY - lastScrollY;
      if (Math.abs(delta) < SCROLL_DELTA_THRESHOLD) return;

      if (delta > 0 && currentScrollY > HIDE_AFTER_SCROLL_Y) {
        setMobileNavHidden(true);
      } else if (delta < 0) {
        showNav();
      }

      lastScrollY = currentScrollY;
    };

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateNavVisibility);
    };

    const handleMediaChange = () => {
      lastScrollY = Math.max(readPageScrollTop(scrollRootRef), 0);
      showNav();
    };

    handleMediaChange();
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      scrollTarget.removeEventListener("scroll", handleScroll);
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, [mobileAutoHideNav, routeActive, scrollRootRef]);

  const className = [
    "app-shell",
    mobileAutoHideNav ? "app-shell--mobile-auto-hide-nav" : "",
    mobileNavHidden ? "is-mobile-nav-hidden" : "",
    backToTopVisible ? "is-back-to-top-visible" : "",
  ].filter(Boolean).join(" ");

  return (
    <IconContext value={PUBLIC_ICON_DEFAULTS}>
      <div className={className}>
        <header className="app-shell__nav-stack">
          <MainNav searchLoading={searchLoading} />
        </header>
        <main className="app-shell__main">{children}</main>
        <Footer />
        <BackToTop onVisibilityChange={setBackToTopVisible} />
      </div>
    </IconContext>
  );
}
