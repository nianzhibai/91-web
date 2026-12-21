import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { act, fireEvent, render } from "./helpers/dom";
import { ToastProvider } from "../src/components/ToastContext";

Object.defineProperty(globalThis, "Window", { configurable: true, value: window.Window });
window.scrollTo = () => {};
window.Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
window.Range.prototype.getBoundingClientRect = () => new window.DOMRect();
const { SettingsPage } = await import("../src/admin/SettingsPage");

async function openSettings(path: string) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      createElement(
        MemoryRouter,
        { initialEntries: [path] },
        createElement(ToastProvider, null, createElement(SettingsPage))
      )
    );
  });
  return view;
}

test("log max total size rejects invalid input in Chinese and blocks saving until resolved or reset", async (t) => {
  let configRequests = 0;
  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (String(input).endsWith("config.yaml")) {
      configRequests += 1;
      return new Response(
        "logging:\n  max_total_size_mb: 30\nsearch:\n  match_directory: false\n",
        { headers: { ETag: '"v1"' } }
      );
    }
    throw new Error(`Unexpected fetch: ${input}`);
  });

  const view = await openSettings("/admin/settings?section=other");
  const sizeInput = () => view.getByLabelText("日志大小上限") as HTMLInputElement;
  const saveButton = () => view.getByRole("button", { name: "预览并保存配置" });
  const resetButton = () => view.getByRole("button", { name: "还原更改" });
  const statusText = () =>
    view.container.querySelector(".admin-config-actions__status")?.textContent;

  // Dirty another setting first so an invalid number cannot be silently dropped on save.
  await act(async () => {
    fireEvent.click(view.getByRole("switch", { name: "搜索匹配目录" }));
  });
  assert.equal(statusText(), "有未保存更改");
  assert.equal(saveButton().getAttribute("aria-disabled"), null);

  await act(async () => {
    fireEvent.change(sizeInput(), { target: { value: "30.5" } });
    fireEvent.keyDown(sizeInput(), { key: "Enter" });
    fireEvent.submit(view.container.querySelector("#config-visual-form")!);
  });
  assert.ok(view.container.textContent?.includes("请输入 30-500 的整数"));
  assert.ok(!view.container.textContent?.includes("Invalid number"));
  assert.equal(statusText(), "配置有误");
  assert.equal(saveButton().getAttribute("aria-disabled"), "true");
  assert.equal(configRequests, 1);
  assert.equal(sizeInput().value, "30.5");

  await act(async () => {
    fireEvent.blur(sizeInput());
    fireEvent.submit(view.container.querySelector("#config-visual-form")!);
  });
  assert.equal(configRequests, 1);
  assert.equal(sizeInput().value, "30.5");

  await act(async () => {
    fireEvent.click(resetButton());
  });
  assert.equal(sizeInput().value, "30");
  assert.equal(statusText(), "已同步");
  assert.ok(!view.container.textContent?.includes("请输入 30-500 的整数"));

  // A rejected visual draft alone still allows reset and clears when switching to source mode.
  await act(async () => {
    fireEvent.change(sizeInput(), { target: { value: "abc" } });
    fireEvent.blur(sizeInput());
  });
  assert.equal(statusText(), "配置有误");
  assert.equal(resetButton().getAttribute("aria-disabled"), null);

  await act(async () => {
    fireEvent.click(view.getByRole("radio", { name: "源码编辑" }));
  });
  assert.equal(statusText(), "已同步");

  await act(async () => {
    fireEvent.click(view.getByRole("radio", { name: "可视化编辑" }));
  });
  assert.equal(sizeInput().value, "30");
  assert.equal(statusText(), "已同步");
});

test("preparing a config diff locks edits and mode switching without flashing saving", async (t) => {
  let resolvePrepare!: (response: Response) => void;
  let configRequests = 0;
  const initialYAML = "logging:\n  max_total_size_mb: 30\n";
  t.mock.method(globalThis, "fetch", (input: string) => {
    if (!String(input).endsWith("config.yaml")) {
      return Promise.reject(new Error(`Unexpected fetch: ${input}`));
    }
    configRequests += 1;
    if (configRequests === 1) {
      return Promise.resolve(new Response(initialYAML, { headers: { ETag: '"v1"' } }));
    }
    return new Promise<Response>((resolve) => {
      resolvePrepare = resolve;
    });
  });

  const view = await openSettings("/admin/settings?section=other");
  const sizeInput = () => view.getByLabelText("日志大小上限") as HTMLInputElement;
  const saveButton = () => view.getByRole("button", { name: "预览并保存配置" });
  const sourceMode = () => view.getByRole("radio", { name: "源码编辑" });
  const statusTexts = () =>
    [
      view.container.querySelector(".admin-config-meta__status")?.textContent,
      view.container.querySelector(".admin-config-actions__status")?.textContent,
    ];

  await act(async () => {
    fireEvent.change(sizeInput(), { target: { value: "128" } });
    fireEvent.blur(sizeInput());
  });
  assert.deepEqual(statusTexts(), ["有未保存更改", "有未保存更改"]);

  await act(async () => {
    fireEvent.click(saveButton());
  });
  assert.equal(configRequests, 2);
  assert.deepEqual(statusTexts(), ["有未保存更改", "有未保存更改"]);
  assert.equal(sizeInput().getAttribute("aria-disabled"), "true");
  assert.equal(saveButton().getAttribute("aria-busy"), "true");
  assert.equal(sourceMode().getAttribute("aria-disabled"), "true");

  await act(async () => {
    fireEvent.click(sourceMode());
  });
  assert.equal(view.container.querySelector("#config-source-form"), null);

  await act(async () => {
    resolvePrepare(new Response(initialYAML, { headers: { ETag: '"v1"' } }));
  });
  assert.ok(view.getByText("确认变更"));
  assert.ok(view.container.textContent?.includes("max_total_size_mb: 128"));
});
