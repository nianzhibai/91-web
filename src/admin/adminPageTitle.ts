export const ADMIN_PAGE_TITLES = [
  { path: "/admin/drives", title: "网盘管理" },
  { path: "/admin/crawlers", title: "爬虫管理" },
  { path: "/admin/videos", title: "视频管理" },
  { path: "/admin/tags", title: "标签管理" },
  { path: "/admin/users", title: "用户管理" },
  { path: "/admin/backup", title: "备份恢复" },
  { path: "/admin/logs", title: "日志查看" },
  { path: "/admin/telegram", title: "Telegram" },
  { path: "/admin/settings", title: "配置面板" },
] as const;

export const DEFAULT_ADMIN_PAGE_TITLE = "后台管理";

export type AdminPagePath = (typeof ADMIN_PAGE_TITLES)[number]["path"];

function normalizeAdminPath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/** Resolve top-level and nested admin routes to their owning page entry. */
export function matchAdminPage(pathname: string): (typeof ADMIN_PAGE_TITLES)[number] | undefined {
  const normalizedPath = normalizeAdminPath(pathname);
  return ADMIN_PAGE_TITLES.find(
    ({ path }) => normalizedPath === path || normalizedPath.startsWith(`${path}/`)
  );
}

/** Resolve both current routes and future nested detail routes to one page title. */
export function getAdminPageTitle(pathname: string): string {
  return matchAdminPage(pathname)?.title ?? DEFAULT_ADMIN_PAGE_TITLE;
}

/** Drive details render their own storage name, so the shared page header is redundant. */
export function shouldShowAdminPageHeader(pathname: string, search = ""): boolean {
  if (normalizeAdminPath(pathname) !== "/admin/drives") return true;
  return !new URLSearchParams(search).get("drive")?.trim();
}
