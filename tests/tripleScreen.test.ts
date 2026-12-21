import "./helpers/dom-environment.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { videoSourceRelayURL } from "../src/lib/videoSource";
import {
  calculateCanvasPixelSize,
  calculateTripleScreenViewport,
  isPortraitVideo,
} from "../src/lib/tripleScreen";

function assertClose(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 0.001, `${actual} != ${expected}`);
}

test("triple screen eligibility only accepts portrait video dimensions", () => {
  assert.equal(isPortraitVideo(1088, 1920), true);
  assert.equal(isPortraitVideo(1920, 1080), false);
  assert.equal(isPortraitVideo(1080, 1080), false);
  assert.equal(isPortraitVideo(0, 1920), false);
  assert.equal(isPortraitVideo(Number.NaN, 1920), false);
});

test("triple screen viewport preserves the three-frame composite ratio", () => {
  const viewport = calculateTripleScreenViewport(1920, 1080, 1088, 1920);
  assert.notEqual(viewport, null);
  assertClose(viewport!.x, 42);
  assertClose(viewport!.y, 0);
  assertClose(viewport!.width, 1836);
  assertClose(viewport!.height, 1080);
  assertClose(viewport!.width / viewport!.height, (1088 * 3) / 1920);
});

test("triple screen viewport letterboxes vertically inside a square player", () => {
  const viewport = calculateTripleScreenViewport(1000, 1000, 1080, 1920);
  assert.notEqual(viewport, null);
  assertClose(viewport!.x, 0);
  assertClose(viewport!.y, 203.7037037037037);
  assertClose(viewport!.width, 1000);
  assertClose(viewport!.height, 592.5925925925926);
  assert.equal(
    calculateTripleScreenViewport(1920, 1080, 1920, 1080),
    null
  );
});

test("triple screen canvas caps device pixel ratio at two", () => {
  assert.deepEqual(calculateCanvasPixelSize(800, 450, 1), {
    width: 800,
    height: 450,
  });
  assert.deepEqual(calculateCanvasPixelSize(800, 450, 3), {
    width: 1600,
    height: 900,
  });
  assert.deepEqual(calculateCanvasPixelSize(800, 450, Number.NaN), {
    width: 800,
    height: 450,
  });
  assert.equal(calculateCanvasPixelSize(0, 450, 2), null);
});

test("triple screen switches backend stream routes to same-origin relay", () => {
  for (const path of ["/p/stream/google/file", "/p/playback/video/cloud-18", "/p/share/share-id/stream", "/p/share/share-id/playback/cloud-18"]) {
    const relay = videoSourceRelayURL(`${path}?playbackId=current#frame`);
    assert.ok(relay);
    const url = new URL(relay, window.location.href);
    assert.equal(url.pathname, path);
    assert.equal(url.searchParams.get("playbackId"), "current");
    assert.equal(url.searchParams.get("tripleScreenRelay"), "1");
    assert.equal(url.hash, "#frame");
  }
  for (const path of ["https://cdn.example/p/playback/video/cloud-18", "/api/video/video", "/p/share/share-id/hls/session/index.m3u8", "/assets/movie.mp4"]) {
    assert.equal(videoSourceRelayURL(path), null);
  }
});
