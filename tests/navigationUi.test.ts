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
    const view = await renderNavigation(t, { mobile, path: "/?q=city" });
    const toggle = view.getByRole("button", { name: "打开菜单" });
    fireEvent.click(toggle);
    const menu = within(view.getByRole("dialog", { name: "浏览视频" }));
    const link = menu.getByRole("link", { name: "最新" });
    link.focus();
    fireEvent.keyDown(link, { key: "/" });
    await waitFor(() => assert.ok(document.activeElement === view.getByRole("textbox")));
    const input = view.getByRole("textbox") as HTMLInputElement;
    assert.equal(input.selectionStart, 0);
    assert.equal(input.selectionEnd, "city".length);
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

test("the search shortcut ignores keystrokes while another modal dialog or sheet is open", async (t) => {
  const view = await renderNavigation(t, { mobile: true });
  const searchToggle = view.getByRole("button", { name: "打开搜索" });

  const nativeDialog = document.createElement("dialog");
  nativeDialog.setAttribute("open", "");
  const dialogButton = document.createElement("button");
  dialogButton.textContent = "确认";
  nativeDialog.append(dialogButton);
  document.body.append(nativeDialog);
  t.after(() => nativeDialog.remove());

  dialogButton.focus();
  const dialogKey = new window.KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true });
  dialogButton.dispatchEvent(dialogKey);
  assert.equal(dialogKey.defaultPrevented, false);
  assert.ok(document.activeElement === dialogButton);
  assert.equal(searchToggle.getAttribute("aria-expanded"), "false");
  nativeDialog.remove();

  const modalSheet = document.createElement("div");
  modalSheet.setAttribute("role", "dialog");
  modalSheet.setAttribute("aria-modal", "true");
  const sheetButton = document.createElement("button");
  sheetButton.textContent = "关闭合集";
  modalSheet.append(sheetButton);
  document.body.append(modalSheet);
  t.after(() => modalSheet.remove());

  sheetButton.focus();
  const sheetKey = new window.KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true });
  sheetButton.dispatchEvent(sheetKey);
  assert.equal(sheetKey.defaultPrevented, false);
  assert.ok(document.activeElement === sheetButton);
  assert.equal(searchToggle.getAttribute("aria-expanded"), "false");
});

test("navigation normalizes trailing slashes on listing and liked routes", async (t) => {
  const listView = await renderNavigation(t, { path: "/list/?q=city&sort=recent" });
  fireEvent.click(listView.getByRole("button", { name: "打开菜单" }));
  const menu = within(listView.getByRole("dialog", { name: "浏览视频" }));
  assert.ok(menu.getByRole("link", { name: "最近观看", current: "page" }));
  assert.equal(menu.getByRole("link", { name: "最新" }).getAttribute("href"), "/list?q=city&sort=latest");
  listView.unmount();

  const likedView = await renderNavigation(t, { path: "/liked/" });
  fireEvent.click(likedView.getByRole("button", { name: "个人中心" }));
  const account = within(likedView.getByRole("dialog", { name: "个人中心" }));
  assert.ok(account.getByRole("link", { name: "我的喜欢", current: "page" }));
});
