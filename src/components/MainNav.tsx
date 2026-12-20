import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Link, NavLink, useLocation, useSearchParams } from "react-router";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { CalendarDotsIcon } from "@phosphor-icons/react/dist/csr/CalendarDots";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/csr/ClockCounterClockwise";
import { CloudArrowUpIcon } from "@phosphor-icons/react/dist/csr/CloudArrowUp";
import { FireIcon } from "@phosphor-icons/react/dist/csr/Fire";
import { GearIcon } from "@phosphor-icons/react/dist/csr/Gear";
import { ListIcon } from "@phosphor-icons/react/dist/csr/List";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { ShuffleIcon } from "@phosphor-icons/react/dist/csr/Shuffle";
import { SignOutIcon } from "@phosphor-icons/react/dist/csr/SignOut";
import { ThumbsUpIcon } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { UserIcon } from "@phosphor-icons/react/dist/csr/User";
import { UserCircleIcon } from "@phosphor-icons/react/dist/csr/UserCircle";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Popover } from "@astryxdesign/core/Popover";
import { IconButton } from "@astryxdesign/core/IconButton";
import { readHomeFeed, readListingSort, withHomeFeed, withListingNavigation } from "@/lib/listingSearchParams";
import { LIKED_VIDEOS_PATH, LIKED_VIDEOS_TITLE, normalizePathname } from "@/lib/videoListingBackground";
import type { SortKey } from "@/types";
import { useAuth } from "@/admin/AuthContext";
import { BrandMark } from "@/components/BrandMark";
import { DialogCloseButton } from "@/components/DialogCloseButton";
import { TikTokIcon } from "@/components/icons/TikTokIcon";
import { SearchPanel } from "@/components/SearchPanel";
import { requestShortsFullscreenOnEntry } from "@/shorts/fullscreen";
import { MOBILE_NAV_QUERY, useMediaQuery } from "@/lib/responsive";
import { useRouteActivity } from "@/lib/routeActivity";
import { useNativeBackHandler } from "@/lib/useNativeBack";

type NavItem = {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
};

const headerSearchIcons = {
  search: <MagnifyingGlassIcon size={18} aria-hidden="true" />,
  clear: <XIcon size={16} aria-hidden="true" />,
};

const homeNavItem = { to: "/", label: "随机推荐", icon: ShuffleIcon };
const shortsNavItem = { to: "/shorts", label: "短视频", icon: TikTokIcon };
const videoListPath = "/list";
const uploadNavItem = { to: "/upload", label: "上传", icon: CloudArrowUpIcon };
const adminNavItem = { to: "/admin", label: "后台", icon: GearIcon };
const likedNavItem = { to: LIKED_VIDEOS_PATH, label: LIKED_VIDEOS_TITLE, icon: ThumbsUpIcon };
const closeAccountLabel = "关闭个人中心";

const sortItems = [
  { key: "relevance", label: "相关度", icon: MagnifyingGlassIcon },
  { key: "latest", label: "最新", icon: CalendarDotsIcon },
  { key: "hot", label: "最热", icon: FireIcon },
  { key: "recent", label: "最近观看", icon: ClockCounterClockwiseIcon },
] satisfies (Omit<NavItem, "to"> & { key: SortKey })[];

type Panel = "browse" | "account";
type Menu = Panel | "search";
type MainNavProps = { searchLoading?: boolean };

function NavLogo({ onClick }: { onClick?: () => void }) {
  return (
    <NavLink to={homeNavItem.to} className="main-nav__logo" aria-label="91 首页" onClick={onClick}>
      <BrandMark className="main-nav__logo-mark" aria-hidden="true" />
    </NavLink>
  );
}

function NavPanel({
  panel, mobile, open, onOpenChange, children,
}: {
  panel: Panel;
  mobile: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  const account = panel === "account";
  const label = account ? "个人中心" : "浏览视频";
  const showClose = open && !mobile;
  const openLabel = account ? label : "打开菜单";
  const closeLabel = account ? closeAccountLabel : "关闭菜单";
  const TriggerIcon = showClose ? XIcon : account ? UserCircleIcon : ListIcon;
  const trigger = {
    className: account ? "main-nav__profile" : "main-nav__toggle",
    label: showClose ? closeLabel : openLabel,
    variant: "ghost",
    size: "lg",
    icon: <TriggerIcon size={account && !showClose ? 25 : 24} aria-hidden="true" />,
  } as const;

  if (!mobile) {
    return (
      <Popover
        label={label}
        isOpen={open}
        onOpenChange={onOpenChange}
        alignment={account ? "end" : "start"}
        width={account ? 320 : 302}
        padding={0}
        isModal={false}
        hasCloseButton={!account}
        closeButtonLabel="关闭导航"
        className={account ? "nav-account-popover" : "nav-browse-popover"}
        content={children}
      >
        {(props) => <IconButton {...trigger} {...props} />}
      </Popover>
    );
  }

  return (
    <>
      <IconButton
        {...trigger}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      />
      <Drawer
        id={id}
        label={label}
        isOpen={open}
        onOpenChange={onOpenChange}
        side={account ? "end" : "start"}
        width="min(85vw, 380px)"
        padding={0}
        className="nav-drawer"
      >
        {children}
      </Drawer>
    </>
  );
}

const MODAL_DIALOG_SELECTOR =
  'dialog[open]:not(.nav-drawer), [role="dialog"][aria-modal="true"]:not(.nav-drawer), [role="alertdialog"][aria-modal="true"]';

function searchNavigationPath(pathname: string): string {
  return normalizePathname(pathname) === videoListPath ? videoListPath : homeNavItem.to;
}

export function MainNav({ searchLoading = false }: MainNavProps) {
  const location = useLocation();
  const [params] = useSearchParams();
  const routeActive = useRouteActivity();
  const mobile = useMediaQuery(MOBILE_NAV_QUERY);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const selectSearchOnFocusRef = useRef(false);
  const { status, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState<Menu | null>(null);
  const searching = mobile && open === "search";
  const hasKeyword = !!params.get("q")?.trim();
  const pathname = normalizePathname(location.pathname);
  const isHome = pathname === homeNavItem.to;
  const onList = pathname === videoListPath;
  const homeFeed = isHome && !hasKeyword && !params.get("tag")?.trim();
  const current = homeFeed ? readHomeFeed(params)
    : isHome || onList ? readListingSort(params) : null;

  function closeSearch() {
    selectSearchOnFocusRef.current = false;
    setOpen(null);
    requestAnimationFrame(() => searchToggleRef.current?.focus());
  }

  useNativeBackHandler(!!open, () => {
    if (searching) closeSearch();
    else setOpen(null);
  }, "menu");

  useLayoutEffect(() => {
    if (searching) {
      const input = searchRef.current?.querySelector("input");
      input?.focus();
      if (selectSearchOnFocusRef.current) {
        selectSearchOnFocusRef.current = false;
        input?.select();
      }
    }
    if (!mobile && open === "search") setOpen(null);
  }, [mobile, open, searching]);

  useEffect(() => {
    if (!routeActive) {
      setOpen(null);
      return;
    }
    let pendingDrawer: Element | null = null;
    let pendingFrame = 0;
    const clearPendingFocus = () => {
      if (pendingDrawer) {
        pendingDrawer.removeEventListener("close", onDrawerClose);
        pendingDrawer = null;
      }
      if (pendingFrame) {
        cancelAnimationFrame(pendingFrame);
        pendingFrame = 0;
      }
    };
    const focusSearch = () => {
      if (mobile) {
        selectSearchOnFocusRef.current = true;
        setOpen("search");
        if (searching) {
          selectSearchOnFocusRef.current = false;
          const input = searchRef.current?.querySelector("input");
          input?.focus();
          input?.select();
        }
        return;
      }
      setOpen(null);
      const input = searchRef.current?.querySelector("input");
      input?.focus();
      input?.select();
    };
    const onDrawerClose = () => {
      pendingDrawer = null;
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = 0;
        focusSearch();
      });
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && searching) {
        event.preventDefault();
        closeSearch();
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
        (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return;
      }
      // Do not steal focus or alter the header while an unrelated modal dialog or sheet is open.
      if (document.querySelector(MODAL_DIALOG_SELECTOR)) return;
      event.preventDefault();
      // The drawer keeps the page inert until its slide-out finishes. Wait
      // for native close so focus return does not override the shortcut.
      const drawer =
        (target instanceof Element && target.closest("dialog.nav-drawer[open]")) ||
        document.querySelector("dialog.nav-drawer[open]");
      if (drawer) {
        clearPendingFocus();
        pendingDrawer = drawer;
        drawer.addEventListener("close", onDrawerClose, { once: true });
        setOpen(null);
      } else {
        focusSearch();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearPendingFocus();
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [routeActive, mobile, searching]);

  // Keep the search and tag when sorting results. Unfiltered home has its
  // own latest feed, while hot and recent belong to the full video list.
  function sortHref(sort: SortKey) {
    if (homeFeed && sort === "latest") {
      return `/?${withHomeFeed(params, "latest")}`;
    }
    const filtered = (isHome && !homeFeed) || onList;
    const next = withListingNavigation(filtered ? params : new URLSearchParams(), { sort, page: 1 });
    const path = filtered ? pathname : videoListPath;
    const query = next.toString();
    return query ? `${path}?${query}` : path;
  }

  function setPanelOpen(panel: Panel, next: boolean) {
    // A previous popover may finish dismissing after a different panel opens.
    setOpen((current) => next ? panel : current === panel ? null : current);
  }

  function closePanel() {
    setOpen(null);
  }

  function browseLink({ to, label, icon: Icon }: NavItem, active: boolean) {
    return (
      <Link
        key={to}
        to={to}
        className="nav-panel__row"
        aria-current={active ? "page" : undefined}
        onClick={closePanel}
      >
        <Icon size={20} aria-hidden="true" />
        {label}
      </Link>
    );
  }

  const accountItems: NavItem[] = [likedNavItem];
  if (isAdmin) {
    if (mobile) accountItems.push(uploadNavItem);
    accountItems.push(adminNavItem);
  }

  return (
    <nav className="main-nav" aria-label="主导航">
      <div className={`container main-nav__inner${searching ? " is-searching" : ""}`}>
        <div className="main-nav__browse">
          <NavPanel
            panel="browse"
            mobile={mobile}
            open={open === "browse"}
            onOpenChange={(next) => setPanelOpen("browse", next)}
          >
            <div className="nav-panel nav-panel--browse">
              {mobile && (
                <div className="nav-panel__header">
                  <NavLogo onClick={closePanel} />
                  <DialogCloseButton icon={<XIcon size={24} />} label="关闭导航" onClose={closePanel} />
                </div>
              )}
              <div className="nav-panel__links">
                {browseLink(homeNavItem, current === "recommend")}
                {sortItems.map(({ key, label, icon }) =>
                  key === "relevance" && !(hasKeyword && (isHome || onList))
                    ? null
                    : browseLink({ to: sortHref(key), label, icon }, current === key)
                )}
              </div>
            </div>
          </NavPanel>
          <Link
            to={shortsNavItem.to}
            replace={isHome}
            className="main-nav__shorts"
            aria-label={shortsNavItem.label}
            onClick={(event) => {
              closePanel();
              // Only a plain primary click enters playback in this window.
              if (event.button === 0 && !event.metaKey && !event.ctrlKey &&
                !event.shiftKey && !event.altKey) {
                void requestShortsFullscreenOnEntry();
              }
            }}
          >
            <shortsNavItem.icon size={20} aria-hidden="true" />
          </Link>
        </div>
        <NavLogo />

        <div ref={searchRef} className="main-nav__search">
          {searching && (
            <IconButton
              className="main-nav__search-toggle"
              label="收起搜索"
              variant="ghost"
              size="lg"
              icon={<ArrowLeftIcon size={20} aria-hidden="true" />}
              onClick={closeSearch}
            />
          )}
          <SearchPanel
            navigationPath={searchNavigationPath(location.pathname)}
            className="search-panel--header"
            icons={headerSearchIcons}
            loading={searchLoading}
          />
        </div>

        <div className="main-nav__actions">
          {mobile ? (
            <IconButton
              ref={searchToggleRef}
              className="main-nav__search-toggle"
              label={hasKeyword ? "查看当前搜索" : "打开搜索"}
              variant="ghost"
              size="lg"
              icon={<MagnifyingGlassIcon size={22} aria-hidden="true" />}
              aria-expanded={searching}
              data-active={hasKeyword || undefined}
              onClick={() => setOpen("search")}
            />
          ) : isAdmin && (
            <IconButton
              as={NavLink}
              href={uploadNavItem.to}
              className="main-nav__upload"
              label={uploadNavItem.label}
              tooltip={uploadNavItem.label}
              variant="ghost"
              size="lg"
              icon={<uploadNavItem.icon size={20} aria-hidden="true" />}
            />
          )}
          <NavPanel
            panel="account"
            mobile={mobile}
            open={open === "account"}
            onOpenChange={(next) => setPanelOpen("account", next)}
          >
            <div className="nav-panel nav-panel--account">
              <div className="nav-panel__header">
                <span className="nav-panel__avatar">
                  <UserIcon size={26} aria-hidden="true" />
                </span>
                <div className="nav-panel__identity">
                  <strong>个人中心</strong>
                  <span>{isAdmin ? "管理员" : "普通用户"}</span>
                </div>
                {mobile && (
                  <DialogCloseButton icon={<XIcon size={24} />} label={closeAccountLabel} onClose={closePanel} />
                )}
              </div>
              <div className="nav-panel__shortcuts">
                {accountItems.map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    className="nav-panel__shortcut"
                    to={to}
                    aria-current={pathname === to ? "page" : undefined}
                    onClick={closePanel}
                  >
                    <span className="nav-panel__shortcut-icon"><Icon size={22} aria-hidden="true" /></span>
                    {label}
                  </Link>
                ))}
              </div>
              {status === "authed" && (
                <>
                  <Divider className="nav-panel__divider" />
                  <Button
                    variant="ghost"
                    size="lg"
                    className="nav-panel__logout"
                    icon={<SignOutIcon size={20} aria-hidden="true" />}
                    label="退出登录"
                    onClick={() => {
                      closePanel();
                      void logout();
                    }}
                  />
                </>
              )}
            </div>
          </NavPanel>
        </div>
      </div>
    </nav>
  );
}
