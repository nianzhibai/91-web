import assert from "node:assert/strict";
import test from "node:test";
import {
  shouldCoverShortsMedia,
  tokenizeShortsTitle,
} from "../src/shorts/shortsFormat";

test("shouldCoverShortsMedia covers portrait shorts on modern phones without over-cropping", () => {
  // Standard 9:16 portrait video across common tall phone viewports.
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 9 / 16, viewportAspect: 9 / 19.5 }),
    true
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 9 / 16, viewportAspect: 9 / 20 }),
    true
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 9 / 16, viewportAspect: 9 / 21 }),
    true
  );

  // Wider portrait (3:4), square, and landscape videos keep letterboxed contain fit.
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 3 / 4, viewportAspect: 9 / 19.5 }),
    false
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 1, viewportAspect: 9 / 19.5 }),
    false
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 16 / 9, viewportAspect: 9 / 19.5 }),
    false
  );

  // Landscape mobile viewports, desktop mode, and unknown dimensions stay contain.
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 9 / 16, viewportAspect: 16 / 9 }),
    false
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: true, mediaAspect: 9 / 16, viewportAspect: 9 / 19.5 }),
    false
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: null, viewportAspect: 9 / 19.5 }),
    false
  );
  assert.equal(
    shouldCoverShortsMedia({ isDesktop: false, mediaAspect: 9 / 16, viewportAspect: 0 }),
    false
  );
});

test("tokenizeShortsTitle isolates short hashtags so they do not wrap mid-tag", () => {
  assert.deepEqual(tokenizeShortsTitle(""), []);
  assert.deepEqual(tokenizeShortsTitle("夏日海边日落"), [
    { text: "夏日海边日落", isTag: false, nowrap: false },
  ]);
  assert.deepEqual(
    tokenizeShortsTitle("你把右手放在我左肩~#甜妹 #日系短发 #纯欲-四月"),
    [
      { text: "你把右手放在我左肩~", isTag: false, nowrap: false },
      { text: "#甜妹", isTag: true, nowrap: true },
      { text: " ", isTag: false, nowrap: false },
      { text: "#日系短发", isTag: true, nowrap: true },
      { text: " ", isTag: false, nowrap: false },
      { text: "#纯欲-四月", isTag: true, nowrap: true },
    ]
  );
  assert.deepEqual(tokenizeShortsTitle("#甜妹#纯欲"), [
    { text: "#甜妹", isTag: true, nowrap: true },
    { text: "#纯欲", isTag: true, nowrap: true },
  ]);
  assert.deepEqual(tokenizeShortsTitle("# 单独井号"), [
    { text: "# 单独井号", isTag: false, nowrap: false },
  ]);
  assert.deepEqual(tokenizeShortsTitle("#这是一个非常长的话题标签超过十四个字"), [
    { text: "#这是一个非常长的话题标签超过十四个字", isTag: true, nowrap: false },
  ]);
});
