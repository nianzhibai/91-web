import "./helpers/dom";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { initializePwaEnvironment } from "../src/lib/pwa";
import { bindVideoMediaSession } from "../src/lib/mediaSession";
import { bindPlaybackWakeLock } from "../src/lib/wakeLock";

const manifest = JSON.parse(
  readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")
) as {
  id: string;
  display: string;
  display_override?: string[];
  orientation?: string;
  background_color: string;
  theme_color: string;
  icons: Array<{ src: string; sizes: string; purpose: string }>;
  shortcuts?: Array<{ name: string; url: string; icons?: Array<{ src: string }> }>;
};
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const tokensCss = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const navigationCss = readFileSync(new URL("../src/styles/navigation.css", import.meta.url), "utf8");
const baseCss = readFileSync(new URL("../src/styles/base.css", import.meta.url), "utf8");

const page = new window.DOMParser().parseFromString(indexHtml, "text/html");

test("iPhone home-screen launch uses the manifest and standalone status bar", () => {
  assert.equal(page.querySelector('link[rel="manifest"]')?.getAttribute("href"), "/manifest.webmanifest");
  assert.equal(page.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute("content"), "yes");
  assert.equal(page.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.getAttribute("content"), "black-translucent");
});

test("manifest declares stable id, theme colors, shortcuts and existing relative icons", () => {
  assert.equal(manifest.id, "/");
  assert.equal(manifest.display, "standalone");
  assert.deepEqual(manifest.display_override, ["standalone", "minimal-ui"]);
  assert.equal(manifest.orientation, "any");
  assert.equal(manifest.background_color, "#0c0c0e");
  assert.equal(manifest.theme_color, "#0c0c0e");

  assert.deepEqual(new Set(manifest.icons.map(icon => icon.purpose)), new Set(["any", "maskable"]));
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith("/"), `icon ${icon.src} should stay relative`);
    const png = readFileSync(new URL(`../public/${icon.src}`, import.meta.url));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, icon.src);
  }

  assert.ok(manifest.shortcuts);
  assert.deepEqual(
    manifest.shortcuts.map((s) => s.url),
    ["/shorts", "/list", "/admin/drives"]
  );
  for (const shortcut of manifest.shortcuts) {
    for (const icon of shortcut.icons ?? []) {
      assert.ok(!icon.src.startsWith("/"));
      assert.ok(existsSync(new URL(`../public/${icon.src}`, import.meta.url)));
    }
  }
});

function inspectPngCorner(url: URL): { colorType: number; pixel: number[] } {
  const data = readFileSync(url);
  const idatChunks: Buffer[] = [];
  let colorType = -1;
  let offset = 8;
  while (offset < data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("ascii", offset + 4, offset + 8);
    const payload = data.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") colorType = payload[9];
    if (type === "IDAT") idatChunks.push(payload);
    offset += 12 + length;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  assert.ok(bpp > 0, `unexpected PNG colorType ${colorType} in ${url.pathname}`);
  const inflated = inflateSync(Buffer.concat(idatChunks));
  // At (0, 0), left/up/up-left neighbors are 0 under every PNG scanline filter.
  return { colorType, pixel: Array.from(inflated.subarray(1, 1 + bpp)) };
}

test("standard/brand icons use transparent RGBA while maskable and touch icons match manifest background", () => {
  const expectedBg = [
    Number.parseInt(manifest.background_color.slice(1, 3), 16),
    Number.parseInt(manifest.background_color.slice(3, 5), 16),
    Number.parseInt(manifest.background_color.slice(5, 7), 16),
  ];

  for (const icon of manifest.icons.filter((entry) => entry.purpose === "any")) {
    const { colorType, pixel } = inspectPngCorner(new URL(`../public/${icon.src}`, import.meta.url));
    assert.equal(colorType, 6, `${icon.src} should be RGBA`);
    assert.equal(pixel[3], 0, `${icon.src} should have transparent corners`);
  }

  const brandIcon = inspectPngCorner(new URL("../src/assets/brand-icon.png", import.meta.url));
  assert.equal(brandIcon.colorType, 6, "brand-icon.png should be RGBA");
  assert.equal(brandIcon.pixel[3], 0, "brand-icon.png should have transparent corners");

  for (const icon of manifest.icons.filter((entry) => entry.purpose === "maskable")) {
    const { colorType, pixel } = inspectPngCorner(new URL(`../public/${icon.src}`, import.meta.url));
    assert.equal(colorType, 2, `${icon.src} should be opaque RGB`);
    assert.deepEqual(pixel, expectedBg, `${icon.src} backdrop should match manifest background_color`);
  }

  const touchHref = page.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href");
  assert.ok(touchHref, "index.html should declare apple-touch-icon");
  const touchIcon = inspectPngCorner(new URL(`../public${touchHref}`, import.meta.url));
  assert.equal(touchIcon.colorType, 2, `${touchHref} should be opaque RGB`);
  assert.deepEqual(touchIcon.pixel, expectedBg, `${touchHref} backdrop should match manifest background_color`);
});

test("theme tokens and standalone stylesheets handle color-scheme and light status bar contrast", () => {
  assert.match(indexHtml, /data-display-mode/);
  assert.match(tokensCss, /:root,\s*:root\[data-theme="dark"\]\s*\{\s*color-scheme:\s*dark;/);
  assert.match(tokensCss, /:root\[data-theme="light"\]\s*\{\s*color-scheme:\s*light;/);
  assert.match(
    navigationCss,
    /html\[data-theme="light"\]\[data-display-mode="standalone"\]\s*\.main-nav::before/
  );
  assert.match(baseCss, /html\[data-display-mode="standalone"\]/);
});

test("initializePwaEnvironment syncs data-display-mode without intercepting browser install prompts", (t) => {
  const cleanup = initializePwaEnvironment(window, document);
  t.after(cleanup);

  assert.equal(document.documentElement.getAttribute("data-display-mode"), "browser");

  const event = new Event("beforeinstallprompt", { cancelable: true });
  window.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
});

test("bindVideoMediaSession syncs metadata, handlers and cleans up on dispose", (t) => {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
  const positions: MediaPositionState[] = [];
  const fakeSession: {
    metadata: unknown;
    playbackState: MediaSessionPlaybackState;
    setActionHandler: (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => void;
    setPositionState: (state: MediaPositionState) => void;
  } = {
    metadata: null,
    playbackState: "none",
    setActionHandler(action, handler) {
      handlers.set(action, handler);
    },
    setPositionState(state) {
      positions.push(state);
    },
  };

  class FakeMediaMetadata {
    title: string;
    artist: string;
    artwork: MediaImage[];
    constructor(init: MediaMetadataInit) {
      this.title = init.title ?? "";
      this.artist = init.artist ?? "";
      this.artwork = init.artwork ?? [];
    }
  }

  Object.defineProperty(navigator, "mediaSession", {
    value: fakeSession,
    configurable: true,
  });
  const previousMediaMetadata = (globalThis as Record<string, unknown>).MediaMetadata;
  (globalThis as Record<string, unknown>).MediaMetadata = FakeMediaMetadata;
  t.after(() => {
    if (previousMediaMetadata === undefined) {
      delete (globalThis as Record<string, unknown>).MediaMetadata;
    } else {
      (globalThis as Record<string, unknown>).MediaMetadata = previousMediaMetadata;
    }
  });

  // An SVG favicon can precede the PNG, but media artwork must still use the PNG.
  const svg = page.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]')!;
  const png = page.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/png"]')!;
  document.head.append(svg, png);
  t.after(() => { svg.remove(); png.remove(); });

  const video = document.createElement("video");
  Object.defineProperty(video, "duration", { value: 120, configurable: true });
  Object.defineProperty(video, "paused", { value: false, configurable: true });
  video.currentTime = 30;

  let prevCalls = 0;
  let nextCalls = 0;
  const handle = bindVideoMediaSession(video, {
    title: "示例视频",
    artworkSrc: "https://example.com/poster.jpg",
    seekStepSeconds: 10,
    onPreviousTrack: () => {
      prevCalls += 1;
    },
    onNextTrack: () => {
      nextCalls += 1;
    },
  });

  assert.equal((fakeSession.metadata as FakeMediaMetadata).title, "示例视频");
  assert.deepEqual((fakeSession.metadata as FakeMediaMetadata).artwork.at(-1), {
    src: png.href,
    sizes: "512x512",
    type: "image/png",
  });
  assert.equal(fakeSession.playbackState, "playing");
  assert.equal(positions.at(-1)?.duration, 120);

  handlers.get("seekforward")?.({ action: "seekforward" });
  assert.equal(video.currentTime, 40);
  handlers.get("seekbackward")?.({ action: "seekbackward" });
  assert.equal(video.currentTime, 30);
  handlers.get("previoustrack")?.({ action: "previoustrack" });
  handlers.get("nexttrack")?.({ action: "nexttrack" });
  assert.equal(prevCalls, 1);
  assert.equal(nextCalls, 1);

  handle.updateMetadata({ title: "新标题" });
  assert.equal((fakeSession.metadata as FakeMediaMetadata).title, "新标题");

  handle.dispose();
  assert.equal(fakeSession.playbackState, "none");
  assert.equal(handlers.get("play"), null);
  assert.equal(handlers.get("nexttrack"), null);
});

test("bindPlaybackWakeLock acquires during playback and releases on pause, hide and dispose", async (t) => {
  let requestCount = 0;
  let releaseCount = 0;
  const fakeNav = {
    wakeLock: {
      request: async () => {
        requestCount += 1;
        return {
          release: async () => {
            releaseCount += 1;
          },
        };
      },
    },
  } as unknown as Navigator;

  document.visibilityState = "visible";
  t.after(() => {
    document.visibilityState = "visible";
  });

  const video = document.createElement("video");
  let paused = true;
  Object.defineProperty(video, "paused", { get: () => paused, configurable: true });

  const unbind = bindPlaybackWakeLock(video, document, fakeNav);
  assert.equal(requestCount, 0);

  paused = false;
  video.dispatchEvent(new Event("playing"));
  await Promise.resolve();
  assert.equal(requestCount, 1);

  document.visibilityState = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(releaseCount, 1);

  document.visibilityState = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  await Promise.resolve();
  assert.equal(requestCount, 2);

  paused = true;
  video.dispatchEvent(new Event("pause"));
  assert.equal(releaseCount, 2);

  unbind();
});
