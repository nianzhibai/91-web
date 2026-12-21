import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createElement, type ReactElement } from "react";
import { act, render } from "./helpers/dom";
import * as api from "../src/admin/api";
import { useAdminResource } from "../src/admin/useAdminResource";
import { TelegramStatusProvider, useTelegramStatus } from "../src/admin/telegram/TelegramStatusProvider";
import { applyTelegramEnabled, getTelegramAvailability, resetTelegramAvailability } from "../src/admin/telegram/availability";
import { useTelegramAvailability } from "../src/admin/telegram/useTelegramAvailability";
import { useDriveListData } from "../src/admin/drive/useDriveListData";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function browser(t: TestContext) {
  resetTelegramAvailability();
  const document = globalThis.document;
  document.hidden = false;
  const window = globalThis.window;
  let renderer: ReturnType<typeof render> | undefined;
  t.after(async () => {
    if (renderer) await act(async () => renderer!.unmount());
    resetTelegramAvailability();
    document.hidden = false;
  });
  return {
    document, window,
    render: async (element: ReactElement) => {
      await act(async () => {
        if (renderer) renderer.rerender(element); else renderer = render(element);
      });
    },
    tick: async (milliseconds: number) => { await act(async () => t.mock.timers.tick(milliseconds)); },
  };
}

test("polling waits for a slow read and repeated refreshes merge into one follow-up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  const reads: ReturnType<typeof deferred<number>>[] = [];
  const signals: AbortSignal[] = [];
  const load = (signal: AbortSignal) => { signals.push(signal); const read = deferred<number>(); reads.push(read); return read.promise; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: 1000, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  await env.tick(3000);
  assert.equal(reads.length, 1);
  assert.equal(signals[0].aborted, false);
  let refreshed!: Promise<void>;
  await act(async () => {
    refreshed = value.refresh();
    for (let i = 0; i < 20; i++) void value.refresh();
    reads[0].resolve(1);
  });
  assert.equal(value.data, 1);
  assert.equal(reads.length, 2);
  await act(async () => { reads[1].resolve(2); await refreshed; });
  assert.equal(value.data, 2);
  await env.tick(999);
  assert.equal(reads.length, 2);
  await env.tick(1);
  assert.equal(reads.length, 3);
});

test("inactive routes and hidden documents cancel reads and ignore their late responses", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  const reads: ReturnType<typeof deferred<number>>[] = [];
  const signals: AbortSignal[] = [];
  const load = (signal: AbortSignal) => { signals.push(signal); const read = deferred<number>(); reads.push(read); return read.promise; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe({ active }: { active: boolean }) { value = useAdminResource(load, { active, intervalMs: 1000, initialData: 0 }); return null; }
  await env.render(createElement(Probe, { active: true }));
  await env.render(createElement(Probe, { active: false }));
  assert.equal(signals[0].aborted, true);
  await env.tick(60_000);
  await value.refresh();
  assert.equal(reads.length, 1);
  await env.render(createElement(Probe, { active: true }));
  assert.equal(reads.length, 2);
  await act(async () => { reads[1].resolve(2); reads[0].resolve(1); });
  assert.equal(value.data, 2);
  await act(async () => { env.document.hidden = true; env.document.dispatchEvent(new Event("visibilitychange")); });
  await env.tick(60_000);
  assert.equal(reads.length, 2);
  await act(async () => { env.document.hidden = false; env.document.dispatchEvent(new Event("visibilitychange")); });
  assert.equal(reads.length, 3);
  assert.equal(value.data, 2);
});

test("failures back off while preserving data and network recovery refreshes immediately", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  let calls = 0;
  let healthy = true;
  const load = async () => { calls++; if (!healthy) throw new Error("offline"); return calls; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: 1000, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  healthy = false;
  await env.tick(1000);
  assert.equal(value.error, "offline");
  assert.equal(value.data, 1);
  await env.tick(1999);
  assert.equal(calls, 2);
  await env.tick(1);
  assert.equal(calls, 3);
  await env.tick(3999);
  assert.equal(calls, 3);
  healthy = true;
  await act(async () => env.window.dispatchEvent(new Event("online")));
  assert.equal(calls, 4);
  assert.equal(value.error, "");
  await env.tick(1000);
  assert.equal(calls, 5);
});

test("a stalled loader times out and releases the resource for its next retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  let calls = 0;
  let firstSignal!: AbortSignal;
  const load = (signal: AbortSignal) => {
    calls++;
    if (calls === 1) { firstSignal = signal; return new Promise<number>(() => undefined); }
    return Promise.resolve(8);
  };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: 1000, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  await env.tick(10_000);
  assert.equal(firstSignal.aborted, true);
  assert.match(value.error, /超时/);
  assert.equal(value.loading, false);
  await env.tick(2000);
  assert.equal(calls, 2);
  assert.equal(value.data, 8);
  assert.equal(value.error, "");
});

test("changing a task's polling interval keeps its healthy in-flight read", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  const first = deferred<number>();
  let calls = 0;
  let firstSignal!: AbortSignal;
  const load = (signal: AbortSignal) => { calls++; if (calls === 1) { firstSignal = signal; return first.promise; } return Promise.resolve(calls); };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe({ intervalMs }: { intervalMs: number }) { value = useAdminResource(load, { active: true, intervalMs, initialData: 0 }); return null; }
  await env.render(createElement(Probe, { intervalMs: 2000 }));
  await env.render(createElement(Probe, { intervalMs: 500 }));
  await env.tick(3000);
  assert.equal(firstSignal.aborted, false);
  assert.equal(calls, 1);
  await act(async () => first.resolve(1));
  assert.equal(value.data, 1);
  await env.tick(500);
  assert.equal(calls, 2);
});

test("drive list checks idle work less often and refreshes storage when work finishes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  let running = false;
  const calls = { list: 0, maintenance: 0, storage: 0 };
  t.mock.method(globalThis, "fetch", async (input: string) => {
    if (input === "/admin/api/drives") {
      calls.list++;
      return Response.json([]);
    }
    if (input === "/admin/api/jobs/scan-all/status") {
      calls.maintenance++;
      return Response.json({ state: running ? "running" : "idle", running, queued: false });
    }
    assert.equal(input, "/admin/api/drives/storage");
    calls.storage++;
    return Response.json({ thumbnailBytes: 0, teaserBytes: 0, totalBytes: 0, availableBytes: 1024, capacityBytes: 1024, drives: {} });
  });
  let value!: ReturnType<typeof useDriveListData>;
  function Probe() { value = useDriveListData(true); return null; }
  await env.render(createElement(Probe));
  assert.deepEqual(calls, { list: 1, maintenance: 1, storage: 1 });
  await env.tick(14_999);
  assert.deepEqual(calls, { list: 1, maintenance: 1, storage: 1 });
  running = true;
  await env.tick(1);
  assert.deepEqual(calls, { list: 2, maintenance: 2, storage: 1 });
  assert.equal(value.maintenanceStatus.running, true);
  await env.tick(2000);
  assert.equal(calls.maintenance, 3);
  await env.tick(3000);
  assert.equal(calls.list, 3);
  running = false;
  await act(async () => { await value.refreshMaintenance(); });
  assert.equal(value.maintenanceStatus.running, false);
  assert.equal(calls.storage, 2);
  const idleCalls = { ...calls };
  await env.tick(14_999);
  assert.deepEqual(calls, idleCalls);
  await env.tick(1);
  assert.deepEqual(calls, { list: idleCalls.list + 1, maintenance: idleCalls.maintenance + 1, storage: idleCalls.storage });
});

test("local mutation acknowledgements cancel older reads without postponing the next refresh", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  const reads: ReturnType<typeof deferred<number>>[] = [];
  const signals: AbortSignal[] = [];
  const load = (signal: AbortSignal) => { signals.push(signal); const read = deferred<number>(); reads.push(read); return read.promise; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: 1000, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  await act(async () => reads[0].resolve(1));
  await env.tick(1000);
  assert.equal(reads.length, 2);
  await act(async () => { value.setData(9); void value.refresh(); });
  assert.equal(signals[1].aborted, true);
  assert.equal(reads.length, 3);
  await act(async () => reads[1].resolve(2));
  assert.equal(value.data, 9);
  await env.tick(3000);
  assert.equal(reads.length, 3);
  await act(async () => reads[2].resolve(10));
  assert.equal(value.data, 10);
  await env.tick(1000);
  assert.equal(reads.length, 4);
});

test("A to B to A creates a fresh query and ignores both old success and old failure", async (t) => {
  const env = browser(t);
  const reads: { key: string; read: ReturnType<typeof deferred<number>>; signal: AbortSignal }[] = [];
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe({ queryKey }: { queryKey: string }) {
    value = useAdminResource((signal) => {
      const read = deferred<number>(); reads.push({ key: queryKey, read, signal }); return read.promise;
    }, { queryKey, active: true, intervalMs: null, initialData: 0 });
    return null;
  }
  await env.render(createElement(Probe, { queryKey: "A" }));
  await env.render(createElement(Probe, { queryKey: "B" }));
  await env.render(createElement(Probe, { queryKey: "A" }));
  assert.deepEqual(reads.map((entry) => entry.key), ["A", "B", "A"]);
  assert.equal(reads[0].signal.aborted, true);
  assert.equal(value.ready, false);
  await act(async () => {
    reads[0].read.resolve(1);
    reads[1].read.reject(new api.APIResponseError(404, "Old query missing"));
  });
  assert.equal(value.loading, true);
  assert.equal(value.error, "");
  await act(async () => reads[2].read.resolve(3));
  assert.equal(value.data, 3);
  assert.equal(value.loading, false);
});

test("invalidating after a mutation discards late errors and keeps the new refresh active", async (t) => {
  const env = browser(t);
  const reads: ReturnType<typeof deferred<number>>[] = [];
  const load = () => { const read = deferred<number>(); reads.push(read); return read.promise; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: null, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  await act(async () => reads[0].resolve(1));
  await act(async () => { void value.refresh(); });
  assert.equal(value.refreshing, true);
  await act(async () => { void value.invalidate(); reads[1].reject(new api.UnauthorizedError()); });
  assert.equal(reads.length, 3);
  assert.equal(value.data, 1);
  assert.equal(value.refreshing, true);
  assert.equal(value.unauthorized, false);
  await act(async () => reads[2].resolve(9));
  assert.equal(value.data, 9);
  assert.equal(value.refreshing, false);
});

test("on-demand resources retry server failures and stop polling after recovery", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  let calls = 0;
  const load = async () => { if (++calls === 1) throw new api.APIResponseError(503, "Unavailable"); return 8; };
  let value!: ReturnType<typeof useAdminResource<number>>;
  function Probe() { value = useAdminResource(load, { active: true, intervalMs: null, initialData: 0 }); return null; }
  await env.render(createElement(Probe));
  assert.equal(value.failure instanceof api.APIResponseError, true);
  await env.tick(2000);
  assert.equal(value.data, 8);
  await env.tick(60_000);
  assert.equal(calls, 2);
  await act(async () => env.window.dispatchEvent(new Event("focus")));
  assert.equal(calls, 3);
});

test("permission failures remain resource errors while unauthorized reads stop", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = browser(t);
  let calls = 0;
  let permission!: ReturnType<typeof useAdminResource<number>>;
  let session!: ReturnType<typeof useAdminResource<number>>;
  const forbidden = async () => { calls++; throw new api.APIResponseError(403, "Forbidden"); };
  const expired = async () => { calls++; throw new api.UnauthorizedError(); };
  function Probe() {
    permission = useAdminResource(forbidden, { active: true, intervalMs: 1000, initialData: 0 });
    session = useAdminResource(expired, { active: true, intervalMs: 1000, initialData: 0 });
    return null;
  }
  await env.render(createElement(Probe));
  assert.equal(permission.unauthorized, false);
  assert.equal(permission.error, "Forbidden");
  assert.equal(session.unauthorized, true);
  await env.tick(60_000);
  assert.equal(calls, 2);
});

test("any admin request reporting 401 expires the session once with a readable message", async (t) => {
  let expired = 0;
  const stop = api.onSessionExpired(() => { expired++; });
  t.after(stop);
  t.mock.method(globalThis, "fetch", async () => new Response("unauthorized", { status: 401 }));
  await assert.rejects(api.listTags(), (error) => {
    assert.ok(error instanceof api.UnauthorizedError);
    assert.equal(error.message, "登录已过期，请重新登录");
    return true;
  });
  assert.equal(expired, 1);
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Forbidden" }, { status: 403 }));
  await assert.rejects(api.listTags(), /Forbidden/);
  assert.equal(expired, 1);
});

function telegramStatus(enabled: boolean): api.TelegramStatus {
  return { enabled, connection: { enabled, state: "connected", botId: "1", username: "example_bot", error: "", lastPoll: "", lastMessage: "",
    cacheAvailableBytes: 0, notificationFailures: 0, config: { enabled, apiBaseUrl: "", allowedUserIds: [], siteBaseUrl: "",
      maxFileSizeBytes: 0, maxPendingJobs: 0, fetchTimeoutSeconds: 0, uploadDriveId: "", uploadDirectory: "" } } };
}

test("saved Telegram settings cancel stale runtime reads without changing navigation through polling", async (t) => {
  const env = browser(t);
  const reads: ReturnType<typeof deferred<Response>>[] = [];
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", (input: string, init: RequestInit) => {
    if (input === "/admin/api/telegram/availability") return Promise.resolve(Response.json({ enabled: true }));
    assert.equal(input, "/admin/api/telegram/status");
    signals.push(init.signal as AbortSignal); const read = deferred<Response>(); reads.push(read); return read.promise;
  });
  let navigation!: ReturnType<typeof useTelegramAvailability>;
  let workspace!: ReturnType<typeof useTelegramStatus>;
  function Navigation() { navigation = useTelegramAvailability(); return null; }
  function Workspace() { workspace = useTelegramStatus(); return null; }
  await env.render(createElement(TelegramStatusProvider, { workspaceActive: true }, createElement(Navigation), createElement(Workspace)));
  assert.equal(reads.length, 1);
  await act(async () => reads[0].resolve(Response.json(telegramStatus(true))));
  assert.equal(navigation.enabled, true);
  await act(async () => { void workspace.refresh(); });
  await act(async () => applyTelegramEnabled(true));
  assert.equal(signals[1].aborted, true);
  assert.equal(reads.length, 3);
  await act(async () => reads[1].resolve(Response.json(telegramStatus(false))));
  assert.equal(navigation.enabled, true);
  assert.equal(getTelegramAvailability().enabled, true);
  await act(async () => reads[2].resolve(Response.json(telegramStatus(true))));
  assert.equal(workspace.data?.enabled, true);
  await act(async () => { void workspace.refresh(); });
  assert.equal(reads.length, 4);
  await act(async () => applyTelegramEnabled(false));
  assert.equal(signals[3].aborted, true);
  assert.equal(navigation.enabled, false);
  assert.equal(reads.length, 4);
  await act(async () => reads[3].resolve(Response.json(telegramStatus(true))));
  assert.equal(navigation.enabled, false);
});
