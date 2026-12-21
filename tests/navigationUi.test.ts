import { act, fireEvent, render, within } from "./helpers/dom";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createElement } from "react";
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

for (const admin of [false, true]) {
  test(`navigation exposes only the permitted shortcuts for ${admin ? "admins" : "users"}`, async (t) => {
    const view = await renderNavigation(t, { admin, path: "/upload" });
    const upload = { name: "上传" };
    assert.equal(view.queryByRole("link", upload)?.getAttribute("href"), admin ? "/upload" : undefined);
    fireEvent.click(view.getByRole("button", { name: "个人中心" }));
    const account = within(view.getByRole("dialog", { name: "个人中心" }));
    assert.equal(account.getByRole("link", { name: "我的喜欢" }).getAttribute("href"), "/liked");
    assert.equal(account.queryByRole("link", { name: "后台" })?.getAttribute("href"), admin ? "/admin" : undefined);
    assert.equal(account.queryByRole("link", upload)?.getAttribute("href"), undefined);
  });
}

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
