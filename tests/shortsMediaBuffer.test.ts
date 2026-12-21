import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTIVE_PRELOAD_BUFFER_SECONDS,
  ACTIVE_PRELOAD_KEEP_SECONDS,
  ACTIVE_PRELOAD_MIN_KEEP_SECONDS,
  bufferedAheadSeconds,
  planSlideMedia,
  preloadBufferSecondsFor,
  preloadKeepSecondsFor,
  videoBufferIsCritical,
  videoBufferedToEnd,
  videoHasComfortableBuffer,
  type BufferedMediaProbe,
} from "../src/shorts/mediaBuffer";

function probe(input: {
  currentTime?: number;
  duration?: number;
  readyState?: number;
  ranges?: Array<[number, number]>;
}): BufferedMediaProbe {
  const ranges = input.ranges ?? [];
  return {
    currentTime: input.currentTime ?? 0,
    duration: input.duration ?? 600,
    readyState: input.readyState ?? 4,
    buffered: {
      length: ranges.length,
      start: (index) => ranges[index][0],
      end: (index) => ranges[index][1],
    },
  };
}

test("bufferedAheadSeconds measures the range containing the playhead", () => {
  assert.equal(
    bufferedAheadSeconds(probe({ currentTime: 10, ranges: [[0, 25]] })),
    15
  );
  // 播放点落在缓冲空洞里时没有可用前向缓冲
  assert.equal(
    bufferedAheadSeconds(
      probe({ currentTime: 10, ranges: [[0, 5], [20, 30]] })
    ),
    0
  );
  // 起点在播放点 0.25s 容差内的区间仍然算数
  assert.equal(
    bufferedAheadSeconds(probe({ currentTime: 10, ranges: [[10.2, 22]] })),
    12
  );
  assert.equal(bufferedAheadSeconds(probe({ ranges: [] })), 0);
});

test("comfortable buffer needs the high watermark or buffered-to-end", () => {
  // readyState 不足时无论缓冲多少都不健康
  assert.equal(
    videoHasComfortableBuffer(
      probe({ currentTime: 0, readyState: 2, ranges: [[0, 60]] })
    ),
    false
  );
  assert.equal(
    videoHasComfortableBuffer(
      probe({ currentTime: 10, ranges: [[0, 10 + ACTIVE_PRELOAD_BUFFER_SECONDS]] })
    ),
    true
  );
  assert.equal(
    videoHasComfortableBuffer(probe({ currentTime: 10, ranges: [[0, 21]] })),
    false
  );
  // 临近片尾：不足高水位但已缓冲到结尾，同样视为健康
  const nearEnd = probe({ currentTime: 25, duration: 30, ranges: [[0, 30]] });
  assert.equal(videoBufferedToEnd(nearEnd), true);
  assert.equal(videoHasComfortableBuffer(nearEnd), true);
});

test("critical buffer needs dropping below the low watermark", () => {
  assert.equal(
    videoBufferIsCritical(
      probe({ currentTime: 0, readyState: 2, ranges: [[0, 60]] })
    ),
    true
  );
  assert.equal(
    videoBufferIsCritical(probe({ currentTime: 10, ranges: [[0, 13]] })),
    true
  );
  assert.equal(
    videoBufferIsCritical(
      probe({ currentTime: 10, ranges: [[0, 10 + ACTIVE_PRELOAD_KEEP_SECONDS]] })
    ),
    false
  );
  // 片尾只剩 3s 可播时不算告急：不会再因网络卡顿
  assert.equal(
    videoBufferIsCritical(
      probe({ currentTime: 17, duration: 20, ranges: [[0, 20]] })
    ),
    false
  );
});

test("keep watermark scales with the gate and never closes the band", () => {
  // 原有的 12s / 4s 组合保持不变
  assert.equal(
    preloadKeepSecondsFor(ACTIVE_PRELOAD_BUFFER_SECONDS),
    ACTIVE_PRELOAD_KEEP_SECONDS
  );
  // 门槛收紧时低水位跟着降，但有地板；两者必须始终拉开距离，
  // 否则滞回退化成单一阈值，会在阈值附近反复授权/收回。
  for (const rate of [0, 1e5, 5e5, 1e6, 5e6, 1e9]) {
    const gate = preloadBufferSecondsFor(rate);
    const keep = preloadKeepSecondsFor(gate);
    assert.ok(keep >= ACTIVE_PRELOAD_MIN_KEEP_SECONDS, `keep floor at rate=${rate}`);
    assert.ok(keep < gate, `keep ${keep} must stay below gate ${gate} at rate=${rate}`);
  }
});

// ---------------------------------------------------------------------------
// 每一屏的媒体安排
// ---------------------------------------------------------------------------

function plan(overrides: Partial<Parameters<typeof planSlideMedia>[0]> = {}) {
  return planSlideMedia({
    offset: 0,
    inCacheWindow: false,
    activeReadyForPreload: false,
    cached: false,
    hasPlaybackUrl: false,
    usesSharedVideo: false,
    ...overrides,
  });
}

test("the next video is always prepared and full preloading waits for the active buffer", () => {
  assert.deepEqual(plan({ offset: 0 }), {
    shouldMount: true, shouldLoad: true, shouldEagerLoad: true, shouldRetainCached: false,
  });
  // 下一条始终挂源，但只用 metadata 轻量准备
  assert.deepEqual(plan({ offset: 1 }), {
    shouldMount: true, shouldLoad: true, shouldEagerLoad: false, shouldRetainCached: false,
  });
  assert.equal(plan({ offset: 2 }).shouldMount, false);
  // 授权后向后两条用 auto 全速拉取，第三条仍不动
  assert.equal(plan({ offset: 1, activeReadyForPreload: true }).shouldEagerLoad, true);
  assert.equal(plan({ offset: 2, activeReadyForPreload: true }).shouldEagerLoad, true);
  assert.equal(plan({ offset: 3, activeReadyForPreload: true }).shouldMount, false);
  // 自适应流只预载紧邻的下一条
  assert.equal(
    plan({ offset: 2, activeReadyForPreload: true, hasPlaybackUrl: true }).shouldLoad,
    false
  );
});

test("revoking the preload grant downgrades buffered videos ahead instead of unmounting them", () => {
  // 当前屏暂停或卡顿时授权被收回：+2 已经下过的数据不能被丢掉重下。
  const granted = plan({ offset: 2, activeReadyForPreload: true, cached: true });
  const revoked = plan({ offset: 2, activeReadyForPreload: false, cached: true });
  assert.equal(granted.shouldEagerLoad, true);
  assert.deepEqual(revoked, {
    shouldMount: true, shouldLoad: true, shouldEagerLoad: false, shouldRetainCached: true,
  });
  // 还没缓冲过的照旧不占资源，预载窗口之外的也不保留
  assert.equal(plan({ offset: 2, cached: false }).shouldMount, false);
  assert.equal(plan({ offset: 3, cached: true }).shouldMount, false);
});

test("buffered videos in the cache window keep their source for swiping back and forth", () => {
  assert.deepEqual(plan({ offset: -2, inCacheWindow: true, cached: true }), {
    shouldMount: true, shouldLoad: true, shouldEagerLoad: false, shouldRetainCached: true,
  });
  // 窗口内但没缓冲过：只留 <video> 壳，不绑定 src
  assert.deepEqual(plan({ offset: -2, inCacheWindow: true }), {
    shouldMount: true, shouldLoad: false, shouldEagerLoad: false, shouldRetainCached: false,
  });
});

test("the iOS shared-video branch only gives the active slide its own media", () => {
  for (const offset of [-1, 1, 2]) {
    assert.deepEqual(
      plan({ offset, usesSharedVideo: true, inCacheWindow: true, cached: true, activeReadyForPreload: true }),
      { shouldMount: false, shouldLoad: false, shouldEagerLoad: false, shouldRetainCached: false }
    );
  }
  assert.equal(plan({ usesSharedVideo: true }).shouldLoad, true);
});
