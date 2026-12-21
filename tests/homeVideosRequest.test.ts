import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchTags,
  invalidateTagsCache,
  readCachedTags,
  updateVideoTags,
} from "../src/data/videos";
import { createTag, deleteTag, updateTag, updateVideo } from "../src/admin/api";

test("forced tag refresh updates cache and preserves existing cache on failure", async (t) => {
  invalidateTagsCache();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  let failNext = false;
  globalThis.fetch = (async () => {
    calls += 1;
    if (failNext) {
      return new Response("error", { status: 503 });
    }
    const tags = [{ id: `tag-${calls}`, label: `标签${calls}`, count: calls }];
    return new Response(JSON.stringify(tags), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    invalidateTagsCache();
  });

  const initial = await fetchTags();
  assert.equal(calls, 1);

  const refreshed = await fetchTags({ force: true });
  assert.equal(calls, 2);
  assert.notDeepEqual(refreshed, initial);
  assert.strictEqual(readCachedTags(), refreshed);

  failNext = true;
  await assert.rejects(() => fetchTags({ force: true }));
  assert.strictEqual(readCachedTags(), refreshed);
});

test("a forced tag refresh is not overwritten by an older slower request", async (t) => {
  invalidateTagsCache();
  const originalFetch = globalThis.fetch;
  const responders: Array<(label: string) => void> = [];
  globalThis.fetch = (() =>
    new Promise<Response>((resolve) => {
      responders.push((label) =>
        resolve(
          new Response(JSON.stringify([{ id: label, label, count: 1 }]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
      );
    })) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    invalidateTagsCache();
  });

  const stale = fetchTags();
  const fresh = fetchTags({ force: true });
  assert.equal(responders.length, 2);

  responders[1]("新");
  const freshTags = await fresh;
  assert.strictEqual(readCachedTags(), freshTags);

  responders[0]("旧");
  await stale;
  assert.strictEqual(readCachedTags(), freshTags);
});

test("tag and video tag mutations invalidate the shared tag cache", async (t) => {
  invalidateTagsCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/tags") {
      return new Response(JSON.stringify([{ id: "tag-1", label: "精选", count: 1 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/admin/api/tags" && method === "POST") {
      return new Response(JSON.stringify({ label: "新标签", classified: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/admin/api/tags/1" && method === "PUT") {
      return new Response(JSON.stringify({ tag: { id: 1, label: "精选", count: 1 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/admin/api/tags/1" && method === "DELETE") {
      return new Response(JSON.stringify({ ok: true, removedVideos: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/admin/api/videos/v1" && method === "PUT") {
      return new Response(JSON.stringify({ id: "v1", tags: ["精选"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/admin/api/videos/v1/tags" && method === "PUT") {
      return new Response(JSON.stringify({ id: "v1", tags: ["精选"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("unexpected", { status: 404 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    invalidateTagsCache();
  });

  const mutations = [
    () => createTag("新标签"),
    () => updateTag(1, { keywords: ["精选"] }),
    () => deleteTag(1),
    () => updateVideo("v1", { tags: ["精选"] }),
    () => updateVideoTags("v1", ["精选"]),
  ];

  for (const mutate of mutations) {
    await fetchTags();
    assert.notEqual(readCachedTags(), null);
    await mutate();
    assert.equal(readCachedTags(), null);
  }
});
