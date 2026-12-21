import "./helpers/dom-environment.ts";
import assert from "node:assert/strict";
import test, { afterEach, type TestContext } from "node:test";
import { createElement } from "react";
import { cleanup, render, act } from "@testing-library/react";
import Artplayer from "artplayer";
import { VideoPlayer } from "../src/components/VideoPlayer";
import { playbackSourceState, retryVideoSource, selectPlaybackMode } from "../src/lib/videoSource";
import { TripleScreenRenderer } from "../src/lib/tripleScreen";
import { createShortsTelemetry } from "@91/client/shorts";
import type { ShortsWatchEventInput } from "../src/data/videos";

for (const name of ["Element", "HTMLMediaElement", "HTMLCanvasElement", "Image"] as const) {
  Object.defineProperty(globalThis, name, { configurable: true, value: window[name] });
}
Object.assign(globalThis, {
  screen: window.screen,
  location: window.location,
  localStorage: window.localStorage,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
});
Artplayer.LOG_VERSION = false;
const paused = new WeakMap<HTMLMediaElement, boolean>();
Object.defineProperty(window.HTMLMediaElement.prototype, "paused", {
  configurable: true, get() { return paused.get(this) ?? true; },
});
window.HTMLMediaElement.prototype.load = () => {};
window.HTMLMediaElement.prototype.pause = function () {
  if (paused.get(this) !== false) return;
  paused.set(this, true);
  this.dispatchEvent(new Event("pause"));
};
window.HTMLMediaElement.prototype.play = async function () {
  paused.set(this, false);
  this.dispatchEvent(new Event("play"));
};
window.HTMLMediaElement.prototype.canPlayType = () => "probably";
const realFetch = window.fetch;
const reconnectDelay = Artplayer.RECONNECT_SLEEP_TIME;
afterEach(() => {
  cleanup();
  window.fetch = realFetch;
  Artplayer.RECONNECT_SLEEP_TIME = reconnectDelay;
});
const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };

function visibilityPlayer(t: TestContext, touch = false) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  if (touch) t.mock.method(window, "matchMedia", (query: string) => Object.assign(new window.EventTarget(), {
    matches: query.includes("pointer: coarse"), media: query, onchange: null,
    addListener() {}, removeListener() {},
  }));
  const view = render(createElement(VideoPlayer, { src: "/sample.mp4", poster: "", title: "Controls" }));
  const art = Artplayer.instances.at(-1)!;
  art.video.currentTime = 1;
  Object.defineProperty(art.video, "readyState", { configurable: true, value: 4 });
  art.video.dispatchEvent(new Event("canplay"));
  const tick = async (milliseconds: number) => { await act(async () => t.mock.timers.tick(milliseconds)); };
  const pointer = (target: EventTarget, type: string) => {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { pointerId: 1, pointerType: touch ? "touch" : "mouse", button: 0, clientX: 0, clientY: 0 });
    target.dispatchEvent(event);
  };
  const tap = () => art.emit("click", new Event("click"));
  return { view, art, tick, pointer, tap };
}

test("playing controls fully hide after three seconds without depending on media timeupdate", async (t) => {
  const { art, tick } = visibilityPlayer(t);
  await act(async () => { await art.video.play(); });
  await tick(2999);
  assert.equal(art.controls.show, true);
  await tick(1);
  assert.equal(art.controls.show, false);
  assert.equal(art.template.$bottom.hasAttribute("inert"), true);
  assert.equal(art.template.$bottom.getAttribute("aria-hidden"), "true");
  assert.equal(art.template.$player.classList.contains("art-mini-progress-bar"), false);
});

test("a progress drag stays visible across mouse leave and hides when released outside", async (t) => {
  const { art, tick, pointer } = visibilityPlayer(t);
  await act(async () => { await art.video.play(); });
  pointer(art.template.$progress, "pointerdown");
  await tick(10_000);
  assert.equal(art.controls.show, true);
  pointer(art.template.$player, "pointerleave");
  await tick(10_000);
  assert.equal(art.controls.show, true);
  pointer(document, "pointerup");
  assert.equal(art.controls.show, false);
  await tick(3000);
  assert.equal(art.controls.show, false);
});

test("an open settings menu pins controls and closing it starts a fresh idle period", async (t) => {
  const { art, tick } = visibilityPlayer(t);
  await act(async () => { await art.video.play(); });
  art.setting.show = true;
  await tick(10_000);
  assert.equal(art.controls.show, true);
  art.setting.show = false;
  await tick(2999);
  assert.equal(art.controls.show, true);
  await tick(1);
  assert.equal(art.controls.show, false);
});

test("touch controls use three seconds and a tap can dismiss them without pausing playback", async (t) => {
  const { art, tick, tap } = visibilityPlayer(t, true);
  await act(async () => { await art.video.play(); });
  await tick(2999);
  assert.equal(art.controls.show, true);
  await tick(1);
  assert.equal(art.controls.show, false);
  tap();
  assert.equal(art.controls.show, true);
  assert.equal(art.video.paused, false);
  tap();
  assert.equal(art.controls.show, false);
  assert.equal(art.video.paused, false);
});

test("locking hides playback controls but allows taps to reveal the unlock button", async (t) => {
  const { art, tick, tap } = visibilityPlayer(t, true);
  await act(async () => { await art.video.play(); });
  art.isLock = true;
  art.emit("lock", true);
  assert.equal(art.template.$bottom.hasAttribute("inert"), true);
  await tick(3000);
  assert.equal(art.controls.show, false);
  tap();
  assert.equal(art.controls.show, true);
  assert.equal(art.template.$bottom.hasAttribute("inert"), true);
  art.isLock = false;
  art.emit("lock", false);
  assert.equal(art.template.$bottom.hasAttribute("inert"), false);
});

async function tripleScreenPlayer() {
  const src = "/p/stream/115/file";
  const requests: string[] = [];
  const original = { id: "original", label: "原画播放", kind: "original", protocol: "file", status: "ready", url: src, mediaType: "video/mp4" };
  const cloud = { id: "cloud", label: "兼容播放", kind: "transcoded", protocol: "hls", status: "unknown", resolveUrl: "/api/video/one/playback?source=cloud" };
  const compatibleURL = "/p/hls/one/session/index.m3u8";
  window.fetch = (async (path) => {
    requests.push(String(path));
    if (String(path).includes("/p/stream/")) return new Response(null, { status: 206 });
    return new Response(JSON.stringify({ sources: [original, String(path).includes("source=cloud")
      ? { ...cloud, status: "ready", url: compatibleURL } : cloud] }), { status: 200 });
  }) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src, playbackUrl: "/api/video/one/playback", title: "Example", poster: "" }));
  await settle();
  const video = view.container.querySelector("video")!;
  const control = view.container.querySelector<HTMLElement>("[data-triple-screen-control]")!;
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: 720 }, videoHeight: { configurable: true, value: 1280 },
    readyState: { configurable: true, value: 4 },
  });
  const frameReady = async () => {
    await act(async () => {
      video.dispatchEvent(new Event("loadedmetadata"));
      video.dispatchEvent(new Event("loadeddata"));
    });
    await settle();
  };
  await frameReady();
  return { view, video, control, requests, frameReady };
}

test("triple screen uses the active compatible source even when its video URL is a blob", async (t) => {
  const enable = t.mock.method(TripleScreenRenderer.prototype, "enable", () => true);
  const env = await tripleScreenPlayer();
  await act(async () => { selectPlaybackMode(env.video, "compatible"); });
  await settle();
  env.video.src = "blob:http://localhost/compatible-video";
  await env.frameReady();
  const requests = env.requests.length;
  await act(async () => { env.control.click(); });
  await settle();
  assert.equal(playbackSourceState(env.video)?.mode, "compatible");
  assert.equal(playbackSourceState(env.video)?.activeSource?.id, "cloud");
  assert.equal(env.video.src, "blob:http://localhost/compatible-video");
  assert.equal(env.requests.length, requests);
  assert.equal(env.control.getAttribute("aria-pressed"), "true");
  assert.equal(enable.mock.callCount(), 1);
  await act(async () => { env.control.click(); });
  assert.equal(env.control.getAttribute("aria-pressed"), "false");
  assert.equal(playbackSourceState(env.video)?.mode, "compatible");
});

test("triple screen restores rendering after compatibility refresh and both playback mode switches", async (t) => {
  const enable = t.mock.method(TripleScreenRenderer.prototype, "enable", () => true);
  const env = await tripleScreenPlayer();
  await act(async () => { selectPlaybackMode(env.video, "compatible"); });
  await settle();
  await env.frameReady();
  await act(async () => { env.control.click(); });
  assert.equal(enable.mock.callCount(), 1);
  await act(async () => { retryVideoSource(env.video); });
  await settle();
  await env.frameReady();
  assert.equal(playbackSourceState(env.video)?.mode, "compatible");
  assert.equal(enable.mock.callCount(), 2);
  await act(async () => { selectPlaybackMode(env.video, "original"); });
  await settle();
  await env.frameReady();
  assert.equal(playbackSourceState(env.video)?.mode, "original");
  assert.match(env.video.src, /tripleScreenRelay=1/);
  await env.frameReady();
  assert.equal(env.control.getAttribute("aria-pressed"), "true");
  await act(async () => { selectPlaybackMode(env.video, "compatible"); });
  await settle();
  await env.frameReady();
  assert.equal(playbackSourceState(env.video)?.mode, "compatible");
  assert.equal(playbackSourceState(env.video)?.activeSource?.id, "cloud");
  assert.equal(env.control.getAttribute("aria-pressed"), "true");
  assert.equal(enable.mock.callCount(), 4);
});

test("ArtPlayer playback selector uses the shared controller without reconnecting an old source", async () => {
  const urls: URL[] = [];
  const original = { id: "original", label: "原画播放", kind: "original", protocol: "file", status: "ready", url: "/p/stream/drive/file", mediaType: "video/mp4" };
  const cloud = { id: "cloud", label: "兼容播放", kind: "transcoded", protocol: "hls", status: "unknown", resolveUrl: "/api/video/one/playback?source=cloud" };
  window.fetch = (async (path) => {
    const url = new URL(String(path));
    urls.push(url);
    return new Response(JSON.stringify({ sources: [original, url.searchParams.get("source") === "cloud" ? { ...cloud, status: "ready", url: "https://hls.example/index.m3u8" } : cloud] }), { status: 200 });
  }) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src: original.url, playbackUrl: "/api/video/one/playback", title: "Example", poster: "" }));
  await settle();
  const video = view.container.querySelector("video")!;
  const art = Artplayer.instances.find((instance) => instance.video === video)!;
  Artplayer.RECONNECT_SLEEP_TIME = 5;
  let reconnects = 0;
  art.on("error", () => { reconnects++; });
  assert.ok(art.setting.find("playback-mode"));
  assert.equal(urls.length, 1);
  const setting = art.setting.find("playback-mode")!;
  await act(async () => { setting.$item.click(); });
  const compatible = view.container.querySelector<HTMLElement>('[data-name="playback-mode-compatible"]');
  assert.ok(compatible);
  await act(async () => { compatible.click(); });
  await settle();
  assert.equal(playbackSourceState(video)?.mode, "compatible");
  assert.equal(playbackSourceState(video)?.activeSource?.id, "cloud");
  assert.equal(urls.length, 2);
  assert.match(art.setting.find("playback-mode")!.tooltip!, /兼容播放/);
  await act(async () => {
    video.dispatchEvent(new Event("error"));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(playbackSourceState(video)?.mode, "compatible");
  assert.equal(playbackSourceState(video)?.activeSource?.id, "cloud");
  assert.equal(reconnects, 0);
});

test("a failed compatibility selection exposes a working original switch in the error overlay", async () => {
  const original = { id: "original", label: "原画播放", kind: "original", protocol: "file", status: "ready", url: "/p/stream/drive/file", mediaType: "video/mp4" };
  const cloud = { id: "cloud", label: "兼容播放", kind: "transcoded", protocol: "hls", status: "unknown", resolveUrl: "/api/video/one/playback?source=cloud" };
  window.fetch = (async (path) => new Response(JSON.stringify({
    sources: [original, String(path).includes("source=cloud") ? { ...cloud, status: "unavailable", message: "兼容播放源暂不可用" } : cloud],
  }), { status: 200 })) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src: original.url, playbackUrl: "/api/video/one/playback", title: "Example", poster: "" }));
  await settle();
  const video = view.container.querySelector("video")!;
  const art = Artplayer.instances.find((instance) => instance.video === video)!;
  await act(async () => { art.setting.find("playback-mode")!.$item.click(); });
  await act(async () => { view.container.querySelector<HTMLElement>('[data-name="playback-mode-compatible"]')!.click(); });
  await settle();
  assert.match(view.getByRole("alert").textContent ?? "", /兼容播放源暂不可用/);
  await act(async () => { view.getByRole("button", { name: "尝试原画播放" }).click(); });
  await settle();
  assert.equal(view.queryByRole("alert"), null);
  assert.equal(playbackSourceState(video)?.mode, "original");
  assert.equal(playbackSourceState(video)?.activeSource?.id, "original");
});

test("rendition menu follows active HLS sources and hides when switching back to the original", async () => {
  const original = { id: "original", label: "原画播放", kind: "original", protocol: "file", status: "ready", url: "/p/stream/drive/file", mediaType: "video/mp4" };
  const cloud = { id: "cloud", label: "兼容播放", kind: "transcoded", protocol: "hls", status: "unknown", resolveUrl: "/api/video/one/playback?source=cloud" };
  const high = { ...cloud, id: "cloud-high", label: "高清", status: "ready", url: "/p/hls/high/index.m3u8" };
  const low = { ...cloud, id: "cloud-low", label: "流畅", status: "ready", url: "/p/hls/low/index.m3u8" };
  window.fetch = (async (path) => {
    const url = new URL(String(path));
    if (url.pathname.startsWith("/p/")) return new Response(null, { status: 206 });
    return new Response(JSON.stringify({ sources: url.searchParams.has("source") ? [original, high, low] : [original, cloud] }), { status: 200 });
  }) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src: original.url, playbackUrl: "/api/video/one/playback", title: "Example", poster: "" }));
  await settle();
  const video = view.container.querySelector("video")!;
  const art = Artplayer.instances.find((instance) => instance.video === video)!;
  await act(async () => { selectPlaybackMode(video, "compatible"); });
  await settle();
  let setting = art.setting.find("playback-rendition")!;
  assert.ok(setting);
  assert.equal(setting.tooltip, "高清");
  assert.equal(setting.selector?.length, 2);
  assert.deepEqual(setting.selector?.map((item) => item.value), ["cloud-high", "cloud-low"]);
  assert.equal(setting.selector?.find((item) => item.value === "cloud-high")?.default, true);
  assert.equal(playbackSourceState(video)?.selectedSourceID, null);

  // Source metadata and playback mode stay the same; only the active rendition
  // changes, so the menu must follow its ID instead of the manual preference.
  Object.defineProperty(video, "error", { configurable: true, value: { code: 3 } });
  await act(async () => { video.dispatchEvent(new Event("error")); });
  await settle();
  setting = art.setting.find("playback-rendition")!;
  assert.equal(playbackSourceState(video)?.activeSource?.id, "cloud-low");
  assert.equal(playbackSourceState(video)?.selectedSourceID, null);
  assert.equal(setting.tooltip, "流畅");
  assert.equal(setting.selector?.find((item) => item.value === "cloud-high")?.default, false);
  assert.equal(setting.selector?.find((item) => item.value === "cloud-low")?.default, true);

  Object.defineProperty(video, "error", { configurable: true, value: null });
  await act(async () => { setting.$item.click(); });
  assert.equal(art.template.$setting.querySelector('[data-name="rendition-auto"]'), null);
  await act(async () => { art.template.$setting.querySelector<HTMLElement>('[data-name="rendition-cloud-low"]')!.click(); });
  assert.equal(playbackSourceState(video)?.selectedSourceID, "cloud-low");

  await act(async () => { selectPlaybackMode(video, "original"); });
  await settle();
  assert.equal(playbackSourceState(video)?.activeSource?.kind, "original");
  assert.ok(!art.setting.find("playback-rendition"));
  assert.equal(art.template.$setting.querySelector('[data-name="playback-rendition"]'), null);

  await act(async () => { selectPlaybackMode(video, "compatible"); });
  await settle();
  assert.equal(playbackSourceState(video)?.activeSource?.id, "cloud-high");
  const restored = art.setting.find("playback-rendition")!;
  assert.ok(restored);
  assert.equal(restored.tooltip, "高清");
  assert.equal(restored.selector?.find((item) => item.value === "cloud-high")?.default, true);
});

test("poster and title changes update the player in place without rebuilding playback", async () => {
  const view = render(createElement(VideoPlayer, { src: "/sample.mp4", poster: "/first.jpg", title: "First" }));
  const art = Artplayer.instances.at(-1)!;
  const instances = Artplayer.instances.length;
  view.rerender(createElement(VideoPlayer, { src: "/sample.mp4", poster: "/second.jpg", title: "Second" }));
  await settle();
  assert.equal(Artplayer.instances.length, instances);
  assert.equal(art.isDestroy, false);
  assert.match(art.template.$poster.style.backgroundImage, /second\.jpg/);
  assert.equal(art.video.getAttribute("aria-label"), "Second");
});

test("a typed iOS MP4 source failure reaches ArtPlayer as a single media error", async (t) => {
  Object.defineProperty(window.navigator, "userAgent", { configurable: true, get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
  // jsdom has no MediaError; the overlay maps its codes to messages.
  Object.defineProperty(globalThis, "MediaError", { configurable: true, value: { MEDIA_ERR_ABORTED: 1, MEDIA_ERR_NETWORK: 2, MEDIA_ERR_DECODE: 3, MEDIA_ERR_SRC_NOT_SUPPORTED: 4 } });
  t.after(() => {
    delete (window.navigator as { userAgent?: string }).userAgent;
    delete (globalThis as { MediaError?: unknown }).MediaError;
  });
  window.fetch = (async () => new Response(null, { status: 206 })) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src: "/sample.mp4", poster: "", title: "iOS", preferTypedMp4SourceOnIOS: true }));
  const video = view.container.querySelector("video")!;
  const art = Artplayer.instances.find((instance) => instance.video === video)!;
  const emit = t.mock.method(art, "emit");
  const source = video.querySelector("source");
  assert.ok(source);
  await act(async () => { source.dispatchEvent(new Event("error")); });
  const mediaErrors = emit.mock.calls.filter((call) => call.arguments[0] === "video:error");
  assert.equal(mediaErrors.length, 1);
  assert.ok(view.getByRole("alert"));
});

test("rendition labels from the server are escaped in the quality tooltip", async () => {
  const original = { id: "original", label: "原画播放", kind: "original", protocol: "file", status: "ready", url: "/p/stream/drive/file", mediaType: "video/mp4" };
  const cloud = { id: "cloud", label: "兼容播放", kind: "transcoded", protocol: "hls", status: "unknown", resolveUrl: "/api/video/one/playback?source=cloud" };
  const high = { ...cloud, id: "cloud-high", label: "<img src=x onerror=alert(1)>", status: "ready", url: "/p/hls/high/index.m3u8" };
  const low = { ...cloud, id: "cloud-low", label: "流畅", status: "ready", url: "/p/hls/low/index.m3u8" };
  window.fetch = (async (path) => {
    const url = new URL(String(path));
    if (url.pathname.startsWith("/p/")) return new Response(null, { status: 206 });
    return new Response(JSON.stringify({ sources: url.searchParams.has("source") ? [original, high, low] : [original, cloud] }), { status: 200 });
  }) as typeof fetch;
  const view = render(createElement(VideoPlayer, { src: original.url, playbackUrl: "/api/video/one/playback", title: "Example", poster: "" }));
  await settle();
  const video = view.container.querySelector("video")!;
  const art = Artplayer.instances.find((instance) => instance.video === video)!;
  await act(async () => { selectPlaybackMode(video, "compatible"); });
  await settle();
  assert.equal(art.template.$setting.querySelector("img"), null);
  assert.match(art.setting.find("playback-rendition")!.tooltip!, /&lt;img/);
});

test("VideoPlayer forwards real playback to detail telemetry without reporting unplayed loads or manual seek loops", async () => {
  const sent: ShortsWatchEventInput[] = [];
  const collector = createShortsTelemetry({
    source: "detail",
    send: (events) => {
      sent.push(...events);
    },
  });
  const callbacks = {
    markPresented: () => collector.markPresented(),
    onTimeUpdate: (time: number, duration?: number, playing?: boolean) =>
      collector.onTimeUpdate(time, duration, playing),
    onPause: () => collector.onPause(),
  };

  // 1) Loaded but never played -> flushing must not emit a false skip.
  collector.activate("detail-idle", 10);
  const idleView = render(
    createElement(VideoPlayer, {
      src: "/sample.mp4",
      poster: "",
      title: "Idle",
      telemetry: callbacks,
    })
  );
  const idleArt = Artplayer.instances.at(-1)!;
  Object.defineProperty(idleArt.video, "readyState", { configurable: true, value: 4 });
  Object.defineProperty(idleArt.video, "duration", { configurable: true, value: 10 });
  idleArt.video.dispatchEvent(new Event("loadeddata"));
  idleArt.video.dispatchEvent(new Event("canplay"));
  idleView.unmount();
  collector.flush({ finalizeCurrent: true });
  assert.deepEqual(sent, []);

  // 2) Real playback + manual seek back from 9s to 0.1s -> counts only real watchMs, not a loop.
  collector.activate("detail-watch", 10);
  const watchView = render(
    createElement(VideoPlayer, {
      src: "/sample.mp4",
      poster: "",
      title: "Watch",
      telemetry: callbacks,
    })
  );
  const watchArt = Artplayer.instances.at(-1)!;
  const video = watchArt.video;
  Object.defineProperty(video, "readyState", { configurable: true, value: 4 });
  Object.defineProperty(video, "duration", { configurable: true, value: 10 });
  await act(async () => {
    await video.play();
    video.currentTime = 0.2;
    video.dispatchEvent(new Event("playing"));
    for (const sec of [2.0, 4.0, 5.2]) {
      video.currentTime = sec;
      video.dispatchEvent(new Event("timeupdate"));
    }
    // User seeks near end and back to start; seeking pauses tracking so no fake loop occurs.
    video.dispatchEvent(new Event("seeking"));
    video.currentTime = 9.0;
    video.dispatchEvent(new Event("timeupdate"));
    video.dispatchEvent(new Event("seeking"));
    video.currentTime = 0.1;
    video.dispatchEvent(new Event("timeupdate"));
  });
  watchView.unmount();
  collector.dispose();

  assert.deepEqual(sent, [
    {
      videoId: "detail-watch",
      source: "detail",
      kind: "partial",
      watchMs: 5000,
      durationMs: 10000,
    },
  ]);
});

test("VideoPlayer credits the final tail segment when pause precedes ended", async () => {
  const sent: ShortsWatchEventInput[] = [];
  const collector = createShortsTelemetry({
    source: "detail",
    send: (events) => {
      sent.push(...events);
    },
  });
  const callbacks = {
    markPresented: () => collector.markPresented(),
    onTimeUpdate: (time: number, duration?: number, playing?: boolean) =>
      collector.onTimeUpdate(time, duration, playing),
    onPause: () => collector.onPause(),
  };

  collector.activate("detail-end", 5);
  const view = render(
    createElement(VideoPlayer, {
      src: "/sample.mp4",
      poster: "",
      title: "Short clip",
      telemetry: callbacks,
    })
  );
  const video = Artplayer.instances.at(-1)!.video;
  Object.defineProperty(video, "readyState", { configurable: true, value: 4 });
  Object.defineProperty(video, "duration", { configurable: true, value: 5 });
  await act(async () => {
    await video.play();
    video.currentTime = 0.2;
    video.dispatchEvent(new Event("playing"));
    for (const sec of [1.5, 3.0, 4.1]) {
      video.currentTime = sec;
      video.dispatchEvent(new Event("timeupdate"));
    }
    video.currentTime = 5;
    Object.defineProperty(video, "paused", { configurable: true, value: true });
    Object.defineProperty(video, "ended", { configurable: true, value: true });
    video.dispatchEvent(new Event("pause"));
    video.dispatchEvent(new Event("ended"));
  });
  view.unmount();
  collector.dispose();

  assert.deepEqual(sent, [
    {
      videoId: "detail-end",
      source: "detail",
      kind: "complete",
      watchMs: 4800,
      durationMs: 5000,
    },
  ]);
});
