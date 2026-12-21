import "./helpers/dom-environment";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ComponentProps } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { SearchPanel } from "../src/components/SearchPanel";
import { act, fireEvent, render } from "./helpers/dom";

// Compare focus as a boolean. A failing assert on two jsdom nodes makes
// node:assert inspect the whole document graph and exhausts memory.
function isFocused(element: Element): boolean {
  return document.activeElement === element;
}

// React's form event handling needs the browser's HTMLFormElement overload.
Object.defineProperty(globalThis, "FormData", { configurable: true, value: window.FormData });

type SearchProps = ComponentProps<typeof SearchPanel>;

function renderSearch(props: SearchProps = {}, initialEntries = ["/list"]) {
  const router = createMemoryRouter([
    { path: "*", element: createElement(SearchPanel, props) },
  ], { initialEntries });
  const view = render(createElement(RouterProvider, { router }));
  const input = view.getByRole("textbox", { name: "搜索关键词" }) as HTMLInputElement;
  const form = view.getByRole("search");
  const submit = view.getByRole("button", { name: "搜索", exact: true });
  return { ...view, router, input, form, submit };
}

test("search keeps typing local and only submits a trimmed keyword on activation", async () => {
  const searches: string[] = [];
  const { input, submit, router } = renderSearch({
    value: "旧关键词", onSearch: (q) => searches.push(q),
  });

  fireEvent.change(input, { target: { value: "  新关键词  " } });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });
  assert.deepEqual(searches, []);
  assert.equal(router.state.location.search, "");

  input.focus();
  fireEvent.click(submit);
  assert.deepEqual(searches, ["新关键词"]);
  assert.equal(input.value, "新关键词");
  assert.equal(isFocused(input), false);
});

test("submitting updates the URL once, resets pagination and tags, and supports history restoration", async () => {
  const { input, submit, router } = renderSearch({ navigationPath: "/" }, [
    "/?q=原关键词&tag=旅行&sort=latest&feed=latest&page=3",
  ]);
  fireEvent.change(input, { target: { value: "  目标关键词  " } });
  assert.equal(new URLSearchParams(router.state.location.search).get("q"), "原关键词");
  fireEvent.click(submit);
  const params = new URLSearchParams(router.state.location.search);
  assert.equal(router.state.location.pathname, "/");
  assert.equal(params.get("q"), "目标关键词");
  assert.equal(params.has("tag"), false);
  assert.equal(params.has("page"), false);
  assert.equal(params.get("sort"), "latest");
  assert.equal(params.get("feed"), "latest");

  await act(async () => { await router.navigate(-1); });
  assert.equal(input.value, "原关键词");
  await act(async () => { await router.navigate(1); });
  assert.equal(input.value, "目标关键词");
});

test("IME confirmation Enter never submits, including Safari's legacy key code", () => {
  const searches: string[] = [];
  const { input, form, submit } = renderSearch({ onSearch: (q) => searches.push(q) });
  input.focus();
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "中文" } });
  assert.equal(fireEvent.keyDown(input, { key: "Enter", isComposing: true }), false);
  fireEvent.submit(form);
  assert.deepEqual(searches, []);
  assert.equal(isFocused(input), true);

  fireEvent.compositionEnd(input);
  assert.equal(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 }), false);
  assert.equal(fireEvent.keyDown(input, { key: "Enter", isComposing: true }), false);
  assert.deepEqual(searches, []);
  assert.equal(isFocused(input), true);
  assert.equal(fireEvent.keyDown(input, { key: "Enter" }), true);
  fireEvent.click(submit);
  assert.deepEqual(searches, ["中文"]);
  assert.equal(isFocused(input), false);
});
