import { fireEvent, render } from "./helpers/dom";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { TagCloud } from "../src/components/TagCloud";
import { invalidateTagsCache } from "../src/lib/tagsCache";

test.afterEach(invalidateTagsCache);

test("tag toggles and 全部 preserve the keyword and ordering, and clear pagination", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json([
    { id: "1", label: "旅行", count: 1 },
    { id: "2", label: "市集", count: 2 },
    { id: "3", label: "隐藏", count: 0 },
  ]));
  const view = render(createElement(MemoryRouter, {
    initialEntries: ["/list?q=city&sort=recent&tag=旅行&page=3"],
  }, createElement(TagCloud)));
  await view.findByRole("navigation", { name: "热门标签" });
  const tag = (name: string) => view.getByRole("link", { name });
  assert.equal(view.queryByRole("link", { name: "隐藏" }), null);
  assert.equal(tag("旅行").getAttribute("aria-current"), "true");
  assert.equal(tag("旅行").getAttribute("href"), "/list?q=city&sort=recent");
  assert.equal(tag("全部").getAttribute("href"), tag("旅行").getAttribute("href"));
  fireEvent.click(tag("市集"));
  assert.equal(tag("市集").getAttribute("aria-current"), "true");
  fireEvent.click(tag("全部"));
  assert.equal(tag("全部").getAttribute("aria-current"), "true");
});

test("a tag from a saved link can still be cleared when the tag list fails or is empty", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
  const view = render(createElement(MemoryRouter, {
    initialEntries: ["/?tag=旅行&feed=latest"],
  }, createElement(TagCloud, { linkBasePath: "/" })));
  const retry = await view.findByRole("button", { name: "重新加载标签" });
  assert.equal(view.getByRole("link", { name: "旅行" }).getAttribute("href"), "/?feed=latest");
  fireEvent.click(retry);
  const clear = await view.findByRole("link", { name: "全部" });
  assert.equal(view.getByRole("link", { name: "旅行" }).getAttribute("aria-current"), "true");
  fireEvent.click(clear);
  assert.equal(view.queryByRole("navigation", { name: "热门标签" }), null);
});
