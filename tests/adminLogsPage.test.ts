import assert from "node:assert/strict";
import test from "node:test";
import {
  type AdminLogEntry,
  clearLogs,
  downloadLogs,
  getLogsMeta,
  listLogs,
  logQueryParams,
  logStreamURL,
} from "../src/admin/api.ts";
import {
  emptyLogFilters,
  filterRuntimeLogEntries,
  type LogFilters,
  toAdminLogFilters,
  withLogPivot,
  withLogSource,
} from "../src/admin/logs/logFilters.ts";
import {
  LOG_INITIAL_VISIBLE_COUNT,
  LOG_LOAD_MORE_COUNT,
  LOG_LOAD_MORE_THRESHOLD_PX,
  nextVisibleLogCount,
  selectVisibleLogEntries,
} from "../src/admin/logs/useLogScroller.ts";
import {
  LOG_BUFFER_LIMIT,
  LOG_FETCH_BATCH_LIMIT,
  LOG_REFRESH_INTERVAL_MS,
  logRefreshRetryDelay,
  mergeRuntimeLogEntries,
  mergeRuntimeLogSnapshot,
} from "../src/admin/logs/useRuntimeLogs.ts";

test("historical queries, metadata, stream URL, and exports use the new API contract", async () => {
  const params = logQueryParams({
    source: "app",
    level: ["warn", "error"],
    component: ["scan", "media"],
    status: "5xx",
    query: "drive-1",
    before: 500,
    from: "2026-09-09T00:00:00Z",
    to: "2026-09-09T01:00:00Z",
  });
  assert.equal(params.get("source"), "app");
  assert.equal(params.get("level"), "warn,error");
  assert.equal(params.get("component"), "scan,media");
  assert.equal(params.get("status"), "5xx");
  assert.equal(params.get("before"), "500");
  assert.equal(params.get("from"), "2026-09-09T00:00:00Z");
  assert.equal(params.get("q"), "drive-1");

  const stream = logStreamURL({ source: "app", level: "error", component: ["scan", "media"], after: 42, limit: 100, before: 10 });
  assert.equal(stream, "/admin/api/logs/stream?after=42&source=app&level=error&component=scan%2Cmedia");

  const originalFetch = globalThis.fetch;
  let requestedURL = "";
  globalThis.fetch = async (input) => {
    requestedURL = String(input);
    if (requestedURL.includes("/logs/meta")) {
      return Response.json({
        storageBytes: 1024,
        maxStorageBytes: 30 * 1024 * 1024,
        totalCount: 12,
        level: "info",
        retentionDays: 14,
        components: ["scan", "media"],
        writeHealth: { failedWrites: 0, droppedWrites: 0 },
      });
    }
    return new Response("all retained matching log entries", { headers: { "Content-Type": "text/plain" } });
  };
  try {
    const meta = await getLogsMeta();
    assert.equal(meta.totalCount, 12);
    assert.deepEqual(meta.components, ["scan", "media"]);

    const blob = await downloadLogs({ level: "error", query: "drive-1", before: 500, format: "jsonl" });
    const url = new URL(requestedURL, "http://localhost");
    assert.equal(url.pathname, "/admin/api/logs/export");
    assert.equal(url.searchParams.get("format"), "jsonl");
    assert.equal(url.searchParams.get("level"), "error");
    assert.equal(url.searchParams.get("q"), "drive-1");
    assert.equal(url.searchParams.has("before"), false);
    assert.equal(await blob.text(), "all retained matching log entries");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("admin log buffering merges live entries and tracks pagination bounds", () => {
  const entry = (id: number): AdminLogEntry => ({
    id,
    timestamp: "2026-08-02T00:00:00Z",
    source: "app",
    level: "info",
    message: `entry-${id}`,
  });

  assert.equal(LOG_REFRESH_INTERVAL_MS, 3000);
  assert.equal(LOG_FETCH_BATCH_LIMIT, 1000);
  assert.equal(LOG_BUFFER_LIMIT, 10000);
  assert.equal(LOG_INITIAL_VISIBLE_COUNT, 100);
  assert.equal(LOG_LOAD_MORE_COUNT, 200);
  assert.equal(LOG_LOAD_MORE_THRESHOLD_PX, 72);
  assert.equal(nextVisibleLogCount(100, 564), 300);
  assert.equal(nextVisibleLogCount(300, 564), 500);
  assert.equal(nextVisibleLogCount(500, 564), 564);
  assert.deepEqual(selectVisibleLogEntries([1, 2, 3, 4], 2), [3, 4]);
  assert.deepEqual(
    mergeRuntimeLogEntries([entry(1), entry(2)], [entry(2), entry(3)], 3).map((item) => item.id),
    [1, 2, 3]
  );
  assert.deepEqual(
    mergeRuntimeLogEntries([entry(1), entry(2)], [entry(3), entry(4)], 3).map((item) => item.id),
    [2, 3, 4]
  );

  const merged = mergeRuntimeLogSnapshot(
    { entries: [entry(1), entry(2)], hasMore: false, nextBefore: 1, nextAfter: 2 },
    [entry(2), entry(3)]
  );
  assert.deepEqual(merged.entries.map((item) => item.id), [1, 2, 3]);
  assert.equal(merged.nextBefore, 1);
  assert.equal(merged.nextAfter, 3);
});

test("admin log filters run locally across structured fields and attrs", () => {
  const entries: AdminLogEntry[] = [
    {
      id: 1,
      timestamp: "2026-08-02T00:00:00Z",
      source: "app",
      level: "debug",
      component: "scan",
      message: "worker ready",
      attrs: { scanned: 42 },
    },
    {
      id: 2,
      timestamp: "2026-08-02T00:00:01Z",
      source: "http",
      level: "warn",
      message: "",
      http: {
        method: "POST",
        status: 429,
        path: "/admin/api/videos",
        remote: "203.0.113.7",
        bytes: 64,
        durationMs: 12.5,
      },
    },
    {
      id: 3,
      timestamp: "2026-08-02T00:00:02Z",
      source: "http",
      level: "error",
      requestId: "req-3",
      message: "",
      http: {
        method: "GET",
        status: 503,
        path: "/api/videos",
        bytes: 128,
        durationMs: 1500,
      },
      error: "upstream unavailable",
    },
  ];

  const filter = (overrides: Partial<LogFilters>, query = "") =>
    filterRuntimeLogEntries(entries, { ...emptyLogFilters, ...overrides }, query).map((entry) => entry.id);

  assert.deepEqual(filter({ source: "app" }), [1]);
  assert.deepEqual(filter({ levels: ["debug"] }), [1]);
  assert.deepEqual(filter({ levels: ["warn", "error"] }), [2, 3]);
  assert.deepEqual(filter({ components: ["scan"] }), [1]);
  assert.deepEqual(filter({ components: ["scan", "media"] }), [1]);
  assert.deepEqual(filter({ components: ["media"] }), []);
  assert.deepEqual(filter({ method: "POST" }), [2]);
  assert.deepEqual(filter({ status: "4xx" }), [2]);
  assert.deepEqual(filter({ status: "5xx" }), [3]);
  assert.deepEqual(filter({ pivot: { key: "requestId", value: "req-3" } }), [3]);
  assert.deepEqual(filter({}, "203.0.113.7"), [2]);
  assert.deepEqual(filter({}, "UPSTREAM"), [3]);
  assert.deepEqual(filter({}, "42"), [1, 2]);
  assert.deepEqual(filter({ source: "http", levels: ["warn"], method: "POST" }), [2]);
});

test("admin log filter transitions keep only filters that apply", () => {
  const httpFilters: LogFilters = { ...emptyLogFilters, source: "http", status: "5xx", method: "GET", levels: ["error"] };
  assert.deepEqual(withLogSource(httpFilters, "app"), {
    ...emptyLogFilters,
    source: "app",
    levels: ["error"],
  });
  assert.deepEqual(withLogSource({ ...emptyLogFilters, source: "app", components: ["scan", "media"] }, ""), emptyLogFilters);
  assert.deepEqual(withLogPivot({ key: "taskId", value: "t-1" }), {
    ...emptyLogFilters,
    pivot: { key: "taskId", value: "t-1" },
  });

  assert.deepEqual(
    toAdminLogFilters({ ...httpFilters, pivot: { key: "requestId", value: "req-9" } }, "timeout"),
    {
      source: "http",
      level: ["error"],
      component: undefined,
      status: "5xx",
      method: "GET",
      requestId: "req-9",
      query: "timeout",
    }
  );
  assert.deepEqual(
    toAdminLogFilters({ ...emptyLogFilters, source: "app", components: ["scan", "media"] }, ""),
    {
      source: "app",
      level: undefined,
      component: ["scan", "media"],
      status: undefined,
      method: undefined,
      query: "",
    }
  );
});

test("admin log reconnect backs off up to thirty seconds", () => {
  assert.equal(logRefreshRetryDelay(1), 3000);
  assert.equal(logRefreshRetryDelay(2), 6000);
  assert.equal(logRefreshRetryDelay(3), 12000);
  assert.equal(logRefreshRetryDelay(4), 24000);
  assert.equal(logRefreshRetryDelay(5), 30000);
  assert.equal(logRefreshRetryDelay(20), 30000);
});

test("admin log API client sends bounded encoded filters and clears logs", async () => {
  const originalFetch = globalThis.fetch;
  let requestedURL = "";
  let requestedInit: RequestInit | undefined;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestedURL = String(input);
    requestedInit = init;
    return Response.json({ entries: [], hasMore: false });
  }) as typeof fetch;

  try {
    await listLogs({
      source: "app",
      level: "error",
      component: "scan",
      method: "POST",
      query: "任务 失败",
      limit: 250,
      before: 99,
    });
    assert.equal(
      requestedURL,
      "/admin/api/logs?limit=250&before=99&source=app&level=error&component=scan&method=POST&q=%E4%BB%BB%E5%8A%A1+%E5%A4%B1%E8%B4%A5"
    );
    assert.equal(requestedInit?.credentials, "include");

    await clearLogs();
    assert.equal(requestedURL, "/admin/api/logs");
    assert.equal(requestedInit?.method, "DELETE");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
