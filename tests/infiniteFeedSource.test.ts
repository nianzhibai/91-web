import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchInfiniteFeedRange,
  homeLatestFeedSource,
  homeRecommendationFeedSource,
  likedFeedSource,
  listingFeedSource,
} from "../src/lib/infiniteFeedSource.ts";

type RecordedRequest = { path: string; init?: RequestInit };

function stubFetch(
  t: { after: (fn: () => void) => void },
  respond: (path: string, init?: RequestInit) => unknown
) {
  const requested: RecordedRequest[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    requested.push({ path, init });
    const response = await respond(path, init);
    if (response instanceof Response) return response;
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  return requested;
}

function feedResponse(overrides: Record<string, unknown> = {}) {
  return {
    items: [{ id: "v1" }],
    total: 90,
    feedToken: "snapshot-token",
    nextCursor: 20,
    exhausted: false,
    ...overrides,
  };
}

test("deep history restoration fetches the complete range in bounded sequential batches", async (t) => {
  const requested = stubFetch(t, (path) => {
    const query = new URL(path, "http://localhost").searchParams;
    const cursor = Number(query.get("cursor"));
    const count = Number(query.get("count"));
    return feedResponse({
      items: Array.from({ length: count }, (_, index) => ({ id: `v${cursor + index}` })),
      total: 1000, nextCursor: cursor + count,
    });
  });
  const result = await fetchInfiniteFeedRange(homeLatestFeedSource(20), {
    cursor: { feedToken: "snapshot-token", position: 0 }, size: 620,
  }, { signal: new AbortController().signal });

  assert.equal(result.items.length, 620);
  assert.equal(result.items[619].id, "v619");
  assert.equal(result.cursor.position, 620);
  assert.deepEqual(requested.map(({ path }) => {
    const query = new URL(path, "http://localhost").searchParams;
    return [query.get("feedToken"), query.get("cursor"), query.get("count")];
  }), [
    ["snapshot-token", "0", "240"],
    ["snapshot-token", "240", "240"],
    ["snapshot-token", "480", "140"],
  ]);
});

test("range restoration stops when the snapshot ends and follows cursor progress across deleted items", async (t) => {
  const requested = stubFetch(t, (path) => {
    const cursor = Number(new URL(path, "http://localhost").searchParams.get("cursor"));
    return feedResponse({
      items: [{ id: `v${cursor}` }], total: 400,
      nextCursor: cursor === 0 ? 300 : 400, exhausted: cursor > 0,
    });
  });
  const result = await fetchInfiniteFeedRange(homeLatestFeedSource(20), {
    cursor: { feedToken: "snapshot-token", position: 0 }, size: 620,
  }, { signal: new AbortController().signal });
  assert.deepEqual(result.items.map(item => item.id), ["v0", "v300"]);
  assert.equal(result.exhausted, true);
  assert.equal(result.cursor.position, 400);
  assert.equal(requested.length, 2);
});

test("aborting a cold restore prevents further batch requests", async (t) => {
  const controller = new AbortController();
  const requested = stubFetch(t, () => {
    controller.abort(new DOMException("navigation changed", "AbortError"));
    return feedResponse({ total: 1000, nextCursor: 240 });
  });
  await assert.rejects(fetchInfiniteFeedRange(homeLatestFeedSource(20), {
    cursor: { feedToken: "snapshot-token", position: 0 }, size: 620,
  }, { signal: controller.signal }), { name: "AbortError" });
  assert.equal(requested.length, 1);
});

test("the listing feed creates a filtered snapshot instead of translating offsets to pages", async (t) => {
  const requested = stubFetch(t, () => feedResponse());
  const source = listingFeedSource({
    q: " 猫 ",
    tag: " 剧情 ",
    sort: "latest",
    pageSize: 20,
  });

  assert.equal(source.batchSize, 20);
  assert.equal(
    source.key,
    listingFeedSource({ q: "猫", tag: "剧情", sort: "latest", pageSize: 14 }).key,
    "响应式批次大小不能改变逻辑列表身份"
  );

  const batch = await source.fetchBatch(
    { cursor: { feedToken: "", position: 0 }, size: 20 },
    { signal: new AbortController().signal }
  );

  assert.deepEqual(batch, {
    items: [{ id: "v1" }],
    total: 90,
    cursor: { feedToken: "snapshot-token", position: 20 },
    exhausted: false,
  });
  assert.equal(requested.length, 1);
  assert.match(requested[0].path, /^\/api\/feed\?/);
  const query = new URLSearchParams(requested[0].path.split("?")[1]);
  assert.equal(query.get("kind"), "listing");
  assert.equal(query.get("cursor"), "0");
  assert.equal(query.get("count"), "20");
  assert.equal(query.get("q"), "猫");
  assert.equal(query.get("tag"), "剧情");
  assert.equal(query.get("sort"), "latest");
  assert.equal(query.has("page"), false);
});

test("a feed with another batch still requires a snapshot token", async (t) => {
  const source = listingFeedSource({
    q: "",
    tag: "",
    sort: "latest",
    pageSize: 20,
  });

  let exhausted = true;
  stubFetch(t, () =>
    exhausted
      ? feedResponse({
          items: [{ id: "only-result" }],
          total: 1,
          feedToken: "",
          nextCursor: 1,
          exhausted: true,
        })
      : feedResponse({ feedToken: "" })
  );

  const completed = await source.fetchBatch(
    { cursor: { feedToken: "", position: 0 }, size: 20 },
    { signal: new AbortController().signal }
  );
  assert.equal(completed.exhausted, true);
  assert.deepEqual(completed.cursor, { feedToken: "", position: 1 });

  exhausted = false;
  await assert.rejects(
    source.fetchBatch(
      { cursor: { feedToken: "", position: 0 }, size: 20 },
      { signal: new AbortController().signal }
    ),
    /Invalid \/api\/feed response/
  );
});

test("the random recommendation feed is a restorable shuffled snapshot", async (t) => {
  const requested = stubFetch(t, () =>
    feedResponse({ total: 300, nextCursor: 60 })
  );
  const source = homeRecommendationFeedSource(20);

  assert.equal(source.key, "home:recommend");
  assert.equal(source.key, homeRecommendationFeedSource(14).key);
  assert.equal(source.batchSize, 20);
  await source.fetchBatch(
    { cursor: { feedToken: "snapshot-token", position: 40 }, size: 20 },
    { signal: new AbortController().signal }
  );

  const url = new URL(requested[0].path, "http://localhost");
  assert.equal(url.pathname, "/api/feed");
  assert.equal(url.searchParams.get("kind"), "recommend");
  assert.equal(url.searchParams.get("feedToken"), "snapshot-token");
  assert.equal(url.searchParams.get("cursor"), "40");
  assert.equal(url.searchParams.get("count"), "20");
});

test("an expired snapshot is exposed as a feed-specific error", async (t) => {
  stubFetch(t, () => new Response("expired", { status: 410 }));
  const source = homeLatestFeedSource(20);

  const error = await source
    .fetchBatch(
      { cursor: { feedToken: "expired-token", position: 20 }, size: 20 },
      { signal: new AbortController().signal }
    )
    .then(
      () => null,
      (reason) => reason
    );
  assert.ok(error instanceof Error);
  assert.equal(source.isExpiredError(error), true);
});

test("aborting a discarded feed request reaches the actual fetch", async (t) => {
  let fetchSignal: AbortSignal | undefined;
  stubFetch(t, (_path, init) => {
    fetchSignal = init?.signal ?? undefined;
    return new Promise((_resolve, reject) => {
      fetchSignal?.addEventListener("abort", () => reject(fetchSignal?.reason), {
        once: true,
      });
    });
  });
  const source = homeRecommendationFeedSource(20);
  const controller = new AbortController();
  const request = source.fetchBatch(
    { cursor: { feedToken: "", position: 0 }, size: 20 },
    { signal: controller.signal }
  );
  controller.abort(new DOMException("discarded", "AbortError"));

  assert.equal(fetchSignal?.aborted, true);
  await assert.rejects(request, { name: "AbortError" });
});

test("personal likes use the signed-in feed, following cursors past skipped items", async (t) => {
  const requested = stubFetch(t, (path) => {
    const params = new URL(path, "http://localhost").searchParams;
    const first = params.get("cursor") === "0";
    return {
      feedToken: "likes-token",
      items: first
        ? [{ id: "latest-like", feedCursor: 1 }]
        : [{ id: "older-like", feedCursor: 4, durationSeconds: 60 }],
      nextCursor: first ? 2 : 4,
      roundComplete: !first,
      total: 4,
    };
  });
  const result = await fetchInfiniteFeedRange(likedFeedSource(20, 1),
    { cursor: { feedToken: "", position: 0 }, size: 20 },
    { signal: new AbortController().signal });
  assert.equal(result.exhausted, true);
  assert.deepEqual(result.items.map(item => [item.id, item.durationSeconds]),
    [["latest-like", 0], ["older-like", 60]]);
  assert.deepEqual(requested.map(({ path }) => {
    const url = new URL(path, "http://localhost");
    return [url.pathname, url.searchParams.get("mode"), url.searchParams.get("cursor"), url.searchParams.get("feedToken")];
  }), [
    ["/api/shorts/next", "liked", "0", null],
    ["/api/shorts/next", "liked", "2", "likes-token"],
  ]);
});

test("likes recognize an expired shorts snapshot", async (t) => {
  stubFetch(t, () => new Response(null, { status: 410 }));
  const source = likedFeedSource(14, 0);
  await assert.rejects(
    source.fetchBatch(
      { cursor: { feedToken: "old", position: 14 }, size: 14 },
      { signal: new AbortController().signal }
    ),
    source.isExpiredError
  );
});
