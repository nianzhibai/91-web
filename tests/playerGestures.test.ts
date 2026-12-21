import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateGestureSeekTarget,
  getPlayerGesturePoint,
  type PlayerGestureFrame,
} from "../src/lib/playerGestures";

const portrait: PlayerGestureFrame = {
  left: 20,
  top: 80,
  width: 390,
  height: 844,
  rotated: false,
};

test("CSS rotation swaps the axes and reverses the local vertical axis", () => {
  const frame = { ...portrait, rotated: true };
  assert.deepEqual(getPlayerGesturePoint({ clientX: 410, clientY: 80 }, frame), {
    x: 0, y: 0, width: 844, height: 390,
  });
  assert.deepEqual(getPlayerGesturePoint({ clientX: 20, clientY: 924 }, frame), {
    x: 844, y: 390, width: 844, height: 390,
  });
});

test("gesture seek caps full-width travel for long videos and preserves full span for short clips", () => {
  assert.equal(
    calculateGestureSeekTarget({ startTime: 300, dx: 390, width: 390, duration: 3600 }),
    420
  );
  assert.equal(
    calculateGestureSeekTarget({ startTime: 300, dx: 844, width: 844, duration: 3600 }),
    480
  );
  assert.equal(
    calculateGestureSeekTarget({ startTime: 10, dx: 195, width: 390, duration: 40 }),
    30
  );
  assert.equal(
    calculateGestureSeekTarget({ startTime: 10, dx: -390, width: 390, duration: 40 }),
    0
  );
});
