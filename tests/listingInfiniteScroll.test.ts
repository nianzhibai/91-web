import { act, fireEvent, render } from "./helpers/dom";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createElement, type ReactElement } from "react";
import { waitFor } from "@testing-library/react/pure";
import { MemoryRouter } from "react-router";
import { AuthProvider } from "../src/admin/AuthContext";
import { setVideoReaction } from "../src/data/videos";
import { notifySessionCleanup } from "../src/lib/sessionCleanup";
import { clearInfiniteListingCache } from "../src/lib/useInfiniteListing";
import HomePage from "../src/pages/HomePage";
import ListingPage from "../src/pages/ListingPage";

// Cards can render without ever entering the preview viewport in jsdom.
if (!globalThis.IntersectionObserver) {
  Object.assign(globalThis, { IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} } });
  test.after(() => { Reflect.deleteProperty(globalThis, "IntersectionObserver"); });
}

function mockListing(t: TestContext, respond: (url: URL) => Response) {
  clearInfiniteListingCache();
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input, window.location.origin);
    if (url.pathname === "/api/auth/me") return Response.json({ authenticated: true, role: "user" });
    if (url.pathname === "/api/tags") return Response.json([]);
    return respond(url);
  });
}

function openPage(path: string, page: ReactElement) {
  return render(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(AuthProvider, null, page)
  ));
}

function card(id: string) {
  return { id, title: id, href: "/video/" + id, sourceLabel: "115网盘", duration: "0:12" };
}

test("refresh replaces recommendations and disappears when switching to latest", async (t) => {
  let round = 0;
  mockListing(t, ({ searchParams }) => Response.json({
    items: [card(searchParams.get("kind") + "-" + ++round)],
    total: 1, feedToken: "", nextCursor: 1, exhausted: true,
  }));
  const view = openPage("/", createElement(HomePage));
  await view.findByText("recommend-1");
  fireEvent.click(view.getByRole("button", { name: "刷新首页" }));
  await view.findByText("recommend-2");
  assert.ok(!view.queryByText("recommend-1"));

  fireEvent.click(view.getByRole("button", { name: "打开菜单" }));
  fireEvent.click(view.getByRole("link", { name: "最新" }));
  await view.findByText("latest-3");
  assert.ok(!view.queryByRole("button", { name: "刷新首页" }));
});

test("a failed next page keeps existing cards and retries the same cursor", async (t) => {
  const cursors: (string | null)[] = [];
  mockListing(t, ({ searchParams }) => {
    cursors.push(searchParams.get("cursor"));
    if (cursors.length === 2) return new Response(null, { status: 400 });
    const first = cursors.length === 1;
    return Response.json({
      items: [card(first ? "first" : "last")], feedToken: "snapshot", total: 21,
      nextCursor: first ? 20 : 21, exhausted: !first,
    });
  });
  const view = openPage("/list", createElement(ListingPage));
  const retry = await view.findByRole("button", { name: "重试" });
  assert.ok(view.getByText("first"));
  assert.ok(view.getByText("115网盘"));
  fireEvent.click(retry);
  await view.findByText("last");
  assert.ok(view.getByText("first"));
  assert.deepEqual(cursors, ["0", "20", "20"]);
});

test("returning after a cache miss restores the snapshot and scroll position", async (t) => {
  const tokens: (string | null)[] = [];
  mockListing(t, ({ searchParams }) => {
    tokens.push(searchParams.get("feedToken"));
    return Response.json({
      items: [card("saved")], feedToken: "original", nextCursor: 1, total: 1, exhausted: true,
    });
  });
  const first = openPage("/list", createElement(ListingPage));
  await first.findByText("saved");
  Object.assign(window, { scrollY: 120 });
  fireEvent.scroll(window);
  first.unmount();

  clearInfiniteListingCache();
  Object.assign(window, { scrollY: 0 });
  t.mock.getter(document.documentElement, "scrollHeight", () => window.innerHeight + 200);
  let restored = 0;
  t.mock.method(window, "scrollTo", (x: number | ScrollToOptions, y?: number) => {
    restored = (typeof x === "number" ? y : x.top) ?? 0;
  });
  openPage("/list", createElement(ListingPage));
  await waitFor(() => assert.equal(restored, 120));
  assert.deepEqual(tokens, [null, "original"]);
});

test("likes are isolated by account and refresh only after a confirmed reaction", async (t) => {
  let likedId = "first";
  let reads = 0;
  mockListing(t, ({ pathname }) => {
    if (pathname.endsWith("/reaction")) {
      if (pathname.includes("unavailable")) return new Response(null, { status: 400 });
      likedId = "";
      return Response.json({ reaction: "none", likes: 0, dislikes: 0 });
    }
    reads++;
    const items = likedId ? [{ ...card(likedId), feedCursor: 1 }] : [];
    return Response.json({
      items, feedToken: likedId, total: items.length, nextCursor: items.length, roundComplete: true,
    });
  });

  const openLikes = () => openPage("/liked", createElement(ListingPage, { liked: true }));
  const first = openLikes();
  await first.findByText("first");
  first.unmount();
  notifySessionCleanup();
  likedId = "second";
  const second = openLikes();
  assert.ok(!second.queryByText("first"));
  await second.findByText("second");
  assert.ok(!second.queryByText("115网盘"));
  assert.ok(second.getByText("0:12"));

  await act(async () => { await assert.rejects(setVideoReaction("unavailable", "like")); });
  assert.equal(reads, 2);
  await act(async () => { await setVideoReaction("second", "none"); });
  await second.findByText("还没有点赞的视频");
  assert.equal(reads, 3);
  second.unmount();

  const filteredLikes = openPage("/liked?q=ignored", createElement(ListingPage, { liked: true }));
  await filteredLikes.findByText("还没有点赞的视频");
  assert.match(filteredLikes.container.querySelector("img")?.getAttribute("src") ?? "", /empty\.webp$/);
});
