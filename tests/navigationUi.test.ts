import { act, fireEvent, render, within } from "./helpers/dom";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createElement } from "react";
import { waitFor } from "@testing-library/react/pure";
import { MemoryRouter } from "react-router";
import { AuthProvider } from "../src/admin/AuthContext";
import { AppShell } from "../src/components/AppShell";
import { MOBILE_NAV_QUERY } from "../src/lib/responsive";

async function renderNavigation(t: TestContext, { mobile = false, admin = false, path = "/" } = {}) {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ authenticated: true, role: admin ? "admin" : "user" })
  );
  if (mobile) {
    const matchMedia = window.matchMedia;
    t.mock.method(window, "matchMedia", (query: string) =>
      Object.assign(matchMedia(query), { matches: query === MOBILE_NAV_QUERY })
    );
  }
  const view = render(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(AuthProvider, null, createElement(AppShell, { children: null }))
  ));
  await act(async () => {});
  return view;
}

test("the browse menu exposes home feeds and restores focus on Escape", async (t) => {
  const view = await renderNavigation(t);
  assert.equal(view.getByRole("link", { name: "短视频" }).getAttribute("href"), "/shorts");
  const toggle = view.getByRole("button", { name: "打开菜单" });
  toggle.focus();
  fireEvent.click(toggle);
  const menu = within(view.getByRole("dialog", { name: "浏览视频" }));
  assert.ok(menu.getByRole("link", { name: "随机推荐", current: "page" }));
  assert.equal(menu.getByRole("link", { name: "最热" }).getAttribute("href"), "/list");
  assert.equal(menu.getByRole("link", { name: "最近观看" }).getAttribute("href"), "/list?sort=recent");
  assert.equal(menu.queryByRole("link", { name: "相关度" }), null);
  const latest = menu.getByRole("link", { name: "最新" });
  latest.focus();
  fireEvent.keyDown(latest, { key: "Escape" });
  await waitFor(() => assert.ok(document.activeElement === toggle));
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
});

for (const path of ["/", "/list"]) {
  test(`sorting results on ${path} retains filters and resets pagination`, async (t) => {
    const view = await renderNavigation(t, { path: path + "?q=city&tag=lake&sort=recent&page=2" });
    fireEvent.click(view.getByRole("button", { name: "打开菜单" }));
    const menu = within(view.getByRole("dialog", { name: "浏览视频" }));
    assert.ok(menu.getByRole("link", { name: "最近观看", current: "page" }));
    assert.equal(menu.getByRole("link", { name: "相关度" }).getAttribute("href"), path + "?q=city&tag=lake");
    assert.equal(menu.getByRole("link", { name: "最新" }).getAttribute("href"), path + "?q=city&tag=lake&sort=latest");
  });
}

test("Escape closes mobile search and returns focus to its trigger", async (t) => {
  const view = await renderNavigation(t, { mobile: true });
  const toggle = view.getByRole("button", { name: "打开搜索" });
  fireEvent.click(toggle);
  const input = view.getByRole("textbox", { name: "搜索关键词" });
  assert.ok(document.activeElement === input);
  fireEvent.keyDown(input, { key: "Escape" });
  await waitFor(() => assert.ok(document.activeElement === toggle));
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
});

for (const mobile of [false, true]) {
  const mode = mobile ? "mobile" : "desktop";
  test(`the search shortcut transfers focus out of the ${mode} menu`, async (t) => {
    const view = await renderNavigation(t, { mobile });
    const toggle = view.getByRole("button", { name: "打开菜单" });
    fireEvent.click(toggle);
    const menu = within(view.getByRole("dialog", { name: "浏览视频" }));
    const link = menu.getByRole("link", { name: "最新" });
    link.focus();
    fireEvent.keyDown(link, { key: "/" });
    await waitFor(() => assert.ok(document.activeElement === view.getByRole("textbox")));
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
  });

  for (const admin of [false, true]) {
    test(`${mode} navigation exposes only the permitted shortcuts for ${admin ? "admins" : "users"}`, async (t) => {
      const view = await renderNavigation(t, { admin, mobile, path: "/upload" });
      const upload = { name: "上传" };
      assert.equal(view.queryByRole("link", upload)?.getAttribute("href"), admin && !mobile ? "/upload" : undefined);
      fireEvent.click(view.getByRole("button", { name: "个人中心" }));
      const account = within(view.getByRole("dialog", { name: "个人中心" }));
      assert.equal(account.getByRole("link", { name: "我的喜欢" }).getAttribute("href"), "/liked");
      assert.equal(account.queryByRole("link", { name: "后台" })?.getAttribute("href"), admin ? "/admin" : undefined);
      assert.equal(account.queryByRole("link", upload)?.getAttribute("href"), admin && mobile ? "/upload" : undefined);
    });
  }
}

test("the account drawer dismisses on system back and on navigating to likes", async (t) => {
  const view = await renderNavigation(t, { mobile: true });
  const toggle = view.getByRole("button", { name: "个人中心" });
  fireEvent.click(toggle);
  const panel = view.getByRole("dialog", { name: "个人中心" });
  fireEvent(panel, new Event("cancel", { cancelable: true }));
  await waitFor(() => assert.ok(!panel.hasAttribute("open")));
  fireEvent.click(toggle);
  fireEvent.click(within(panel).getByRole("link", { name: "我的喜欢" }));
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  fireEvent.click(toggle);
  assert.ok(within(panel).getByRole("link", { name: "我的喜欢", current: "page" }));
});
