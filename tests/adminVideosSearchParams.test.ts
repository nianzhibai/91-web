import assert from "node:assert/strict";
import test from "node:test";

import {
  buildVideoSourceNameMap,
  LOCAL_UPLOAD_SOURCE_ID,
  mergedVideoSourceOptions,
  TELEGRAM_LOCAL_SOURCE_ID,
} from "../src/admin/videoSourceNames.ts";
import {
  adminVideosSourceFilter,
  readAdminVideosPage,
  readAdminVideosSourceKey,
  withAdminVideosPage,
  withAdminVideosSourceKey,
} from "../src/admin/videosSearchParams.ts";

test("admin video page falls back to the first page for invalid URL values", () => {
  for (const value of ["", "0", "-1", "1.5", "01", "abc", "9007199254740992"]) {
    assert.equal(readAdminVideosPage(new URLSearchParams({ page: value })), 1);
  }
  assert.equal(readAdminVideosPage(new URLSearchParams()), 1);
});

test("admin video page URL updates preserve the active tab and omit page one", () => {
  const original = new URLSearchParams("tab=blacklist");

  const paged = withAdminVideosPage(original, 4);
  assert.equal(paged.get("tab"), "blacklist");
  assert.equal(paged.get("page"), "4");
  assert.equal(original.get("page"), null, "the current location must not be mutated");

  const firstPage = withAdminVideosPage(paged, 1);
  assert.equal(firstPage.get("tab"), "blacklist");
  assert.equal(firstPage.get("page"), null);
});

test("admin video sources use typed URL keys without colliding drive and crawler ids", () => {
  assert.equal(readAdminVideosSourceKey(new URLSearchParams()), "all");
  assert.equal(
    readAdminVideosSourceKey(new URLSearchParams("source=drive%3Ashared")),
    "drive:shared"
  );
  assert.equal(
    readAdminVideosSourceKey(new URLSearchParams("source=crawler%3Ashared")),
    "crawler:shared"
  );
  assert.equal(readAdminVideosSourceKey(new URLSearchParams("source=drive%3A")), "all");
  assert.equal(readAdminVideosSourceKey(new URLSearchParams("source=unknown%3Aid")), "all");

  assert.deepEqual(adminVideosSourceFilter("drive:shared"), {
    driveId: "shared",
    crawlerId: "",
    sourceKind: "",
  });
  assert.deepEqual(adminVideosSourceFilter("crawler:shared"), {
    driveId: "",
    crawlerId: "shared",
    sourceKind: "",
  });
});

test("Telegram source remains distinct from storage and survives URL round trips", () => {
  const params = withAdminVideosSourceKey(new URLSearchParams("page=2"), "telegram");
  assert.equal(readAdminVideosSourceKey(params), "telegram");
  assert.deepEqual(adminVideosSourceFilter("telegram"), {
    driveId: "", crawlerId: "", sourceKind: "telegram",
  });
  assert.deepEqual(adminVideosSourceFilter("drive:telegram"), {
    driveId: "telegram", crawlerId: "", sourceKind: "",
  });
  assert.equal(withAdminVideosSourceKey(params, "all").has("source"), false);
});

test("video source labels and merged filters include drives, crawlers, local uploads and telegram", () => {
  const drives = [
    { id: "d-quark", name: "夸克主力" },
    { id: LOCAL_UPLOAD_SOURCE_ID, name: "ignored-duplicate" },
  ] as Parameters<typeof mergedVideoSourceOptions>[0];
  const crawlers = [
    { id: "c-daily", name: "每日抓取" },
  ] as Parameters<typeof mergedVideoSourceOptions>[1];

  const names = buildVideoSourceNameMap(drives, crawlers);
  assert.equal(names.get("d-quark"), "夸克主力");
  assert.equal(names.get("c-daily"), "每日抓取");
  assert.equal(names.get(LOCAL_UPLOAD_SOURCE_ID), "本地存储");
  assert.equal(names.get(TELEGRAM_LOCAL_SOURCE_ID), "Telegram");

  assert.deepEqual(mergedVideoSourceOptions(drives, crawlers, false), [
    { value: "", label: "全部来源" },
    { value: "d-quark", label: "夸克主力" },
    { value: LOCAL_UPLOAD_SOURCE_ID, label: "本地存储" },
    { value: "c-daily", label: "每日抓取" },
  ]);
  assert.deepEqual(mergedVideoSourceOptions(drives, crawlers, true), [
    { value: "", label: "全部来源" },
    { value: "d-quark", label: "夸克主力" },
    { value: LOCAL_UPLOAD_SOURCE_ID, label: "本地存储" },
    { value: TELEGRAM_LOCAL_SOURCE_ID, label: "Telegram" },
    { value: "c-daily", label: "每日抓取" },
  ]);
});
