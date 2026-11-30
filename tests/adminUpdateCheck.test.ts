import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readAdminSDKSource } from "./helpers/sdkSource.ts";

const layoutSource = readFileSync(new URL("../src/admin/AdminLayout.tsx", import.meta.url), "utf8");
const sidebarFooterSource = readFileSync(
  new URL("../src/admin/AdminSidebarFooter.tsx", import.meta.url),
  "utf8"
);
const appSource = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
// Wire shapes live in the generated contract; the admin module aliases them.
const apiSource = readAdminSDKSource();
const adminCss = readFileSync(new URL("../src/styles/admin.css", import.meta.url), "utf8");

function ruleBody(selector: string): string {
  const start = adminCss.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `missing ${selector}`);
  return adminCss.slice(start, adminCss.indexOf("}", start));
}

test("theme, home, update, and logout live in the sidebar footer", () => {
  assert.match(sidebarFooterSource, /className="admin-sidebar__footer"/);
  assert.match(
    sidebarFooterSource,
    /className="admin-sidebar__actions"[\s\S]*?href="\/"[\s\S]*?label="返回主站"[\s\S]*?label=\{checkingUpdate \? "正在检查更新" : "检查更新"\}[\s\S]*?admin-sidebar__action--danger[\s\S]*?label=\{loggingOut \? "正在退出" : "退出登录"\}/
  );
  assert.match(ruleBody(".admin-sidebar__action--danger"), /margin-left\s*:\s*auto/);
  assert.match(
    layoutSource,
    /<\/nav>\s*<AdminSidebarFooter[\s\S]*?checkingUpdate=\{checkingUpdate\}[\s\S]*?loggingOut=\{loggingOut\}[\s\S]*?\/>\s*<\/aside>/
  );
  assert.doesNotMatch(layoutSource, /admin-sidebar__brand|管理后台/);
  assert.doesNotMatch(layoutSource, /to="\/admin\/theme"|admin-nav__action|admin-sidebar__mobile-panel/);
  assert.doesNotMatch(adminCss, /admin-global-action|admin-theme-popover|--admin-global-actions-width/);
  assert.match(ruleBody(".admin-sidebar__footer"), /flex\s*:\s*0 0 auto/);
  assert.match(ruleBody(".admin-nav"), /overflow-y\s*:\s*auto/);
});

test("system navigation orders backup, logs, then settings", () => {
  assert.match(
    layoutSource,
    /label: "系统"[\s\S]*?to: "\/admin\/backup"[\s\S]*?to: "\/admin\/logs"[\s\S]*?to: "\/admin\/settings"/
  );
});

test("global theme picker persists the site-wide setting and rolls back failures", () => {
  assert.match(sidebarFooterSource, /const activeTheme = useCurrentTheme\(\);/);
  assert.match(sidebarFooterSource, /api\s*\.getSettings\(\)/);
  assert.match(sidebarFooterSource, /const previous = activeTheme;\s*applyTheme\(next\);/);
  assert.match(sidebarFooterSource, /await api\.updateSettings\(\{ theme: next \}\)/);
  assert.match(sidebarFooterSource, /catch \(error\) \{\s*applyTheme\(previous\);/);
  assert.match(sidebarFooterSource, /<SegmentedControl\s+label="全站主题"[\s\S]*?value="dark"[\s\S]*?value="light"/);
  // The theme change is its own confirmation; only the rollback is announced.
  assert.doesNotMatch(sidebarFooterSource, /主题已更新/);
  assert.match(sidebarFooterSource, /show\(error instanceof Error \? error\.message : "保存失败", "error"\)/);
  assert.doesNotMatch(layoutSource, /已退出登录/);
});

test("legacy theme page route redirects to the admin landing page", () => {
  assert.doesNotMatch(appSource, /const ThemePage|import\("@\/admin\/ThemePage"\)/);
  assert.match(
    appSource,
    /<Route path="theme" element=\{<Navigate to="\/admin\/drives" replace \/>\} \/>/
  );
});

test("available updates open a release notes dialog", () => {
  assert.match(apiSource, /releaseNotes\?: string/);
  assert.match(layoutSource, /const \[availableUpdate, setAvailableUpdate\] = useState<api\.UpdateCheck \| null>\(null\)/);
  assert.match(layoutSource, /if \(result\.hasUpdate\) \{\s*setAvailableUpdate\(result\)/);
  assert.match(layoutSource, /className="admin-modal--release-notes"/);
  assert.match(layoutSource, /aria-label="Release Note"/);
  assert.match(layoutSource, /availableUpdate\.releaseNotes\?\.trim\(\) \|\| "该版本未提供 Release Note。"/);
  assert.match(layoutSource, /href=\{availableUpdate\.releaseUrl\}/);
  assert.doesNotMatch(layoutSource, /onClick=\{\(\) => setAvailableUpdate\(null\)\}>\s*关闭\s*<\/button>/);
  assert.match(adminCss, /\.admin-release-notes__content div\s*\{[^}]*white-space:\s*pre-wrap/s);
  assert.match(layoutSource, /size="lg"\s*className="admin-modal--release-notes"/);
  assert.doesNotMatch(adminCss, /\.admin-modal--release-notes\s*\{/);
  assert.match(adminCss, /\.admin-modal--release-notes \.admin-modal__header,[\s\S]*?\.admin-modal--release-notes \.admin-modal__footer\s*\{[^}]*border:\s*0;/);
  assert.doesNotMatch(layoutSource, /dangerouslySetInnerHTML/);
});
