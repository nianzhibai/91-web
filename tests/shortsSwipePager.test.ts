import assert from "node:assert/strict";
import test from "node:test";
import {
  SHORTS_PAGER_FLICK_MS,
  SHORTS_PAGER_FLICK_VELOCITY_PX_PER_MS,
  SHORTS_PAGER_MIN_COMMIT_PX,
  SHORTS_PAGER_VELOCITY_WINDOW_MS,
  computeShortsPagerVelocity,
  applyShortsPagerEdgeResistance,
  measureOffsetWithinSlide,
  parseTranslateY,
  resolveShortsPagerTargetIndex,
} from "../src/shorts/useShortsSwipePager";
import {
  INITIAL_SHORTS_WHEEL_STATE,
  SHORTS_WHEEL_GESTURE_GAP_MS,
  SHORTS_WHEEL_STEP_PX,
  SHORTS_WHEEL_LINE_HEIGHT_PX,
  normalizeShortsWheelDelta,
  resolveShortsWheelStep,
} from "../src/shorts/wheelGesture";

const VIEWPORT = 900;

function release(overrides: {
  deltaY: number;
  elapsedMs: number;
  velocityPxPerMs?: number;
  anchorIndex?: number;
  slideCount?: number;
  viewportHeight?: number;
}) {
  return resolveShortsPagerTargetIndex({
    deltaY: overrides.deltaY,
    elapsedMs: overrides.elapsedMs,
    // 默认按"慢拖到位"处理，速度通路单独测
    velocityPxPerMs: overrides.velocityPxPerMs ?? 0,
    viewportHeight: overrides.viewportHeight ?? VIEWPORT,
    anchorIndex: overrides.anchorIndex ?? 5,
    slideCount: overrides.slideCount ?? 20,
  });
}

// ---------------------------------------------------------------------------
// 切屏判定（对齐 zyronon/douyin utils/slide.ts 的三段式规则）
// ---------------------------------------------------------------------------

test("tiny swipes never switch videos, however fast they are", () => {
  // 距离不足门槛：再快也当误触，回弹到当前视频
  assert.equal(release({ deltaY: -19, elapsedMs: 10 }), 5);
  assert.equal(release({ deltaY: 19, elapsedMs: 10 }), 5);
  assert.equal(release({ deltaY: 0, elapsedMs: 1 }), 5);
  // 恰好等于门槛就不再算"太短"，此时按时间判定
  assert.equal(release({ deltaY: -SHORTS_PAGER_MIN_COMMIT_PX, elapsedMs: 10 }), 6);
});

test("swipes past one third of the screen switch even when they are slow", () => {
  const past = -(VIEWPORT / 3) - 1;
  assert.equal(release({ deltaY: past, elapsedMs: 5_000 }), 6);
  assert.equal(release({ deltaY: -past, elapsedMs: 5_000 }), 4);
  // 恰好等于 1/3 不算"够长"，退回按时间判定
  assert.equal(release({ deltaY: -VIEWPORT / 3, elapsedMs: 5_000 }), 5);
  assert.equal(release({ deltaY: -VIEWPORT / 3, elapsedMs: 100 }), 6);
});

test("mid-range swipes fall back to how fast the finger left the screen", () => {
  assert.equal(release({ deltaY: -60, elapsedMs: SHORTS_PAGER_FLICK_MS - 1 }), 6);
  assert.equal(release({ deltaY: 60, elapsedMs: SHORTS_PAGER_FLICK_MS - 1 }), 4);
  // 慢慢拖一小段再松手：回弹，防止误触
  assert.equal(release({ deltaY: -60, elapsedMs: SHORTS_PAGER_FLICK_MS }), 5);
  assert.equal(release({ deltaY: -60, elapsedMs: 900 }), 5);
});

test("a gesture never skips a video, and never runs off either end", () => {
  // 一次手势最多切一屏
  assert.equal(release({ deltaY: -VIEWPORT * 3, elapsedMs: 20 }), 6);
  // 首屏继续下拉 / 末屏继续上滑都只能回弹
  assert.equal(release({ deltaY: 400, elapsedMs: 20, anchorIndex: 0 }), 0);
  assert.equal(
    release({ deltaY: -400, elapsedMs: 20, anchorIndex: 19, slideCount: 20 }),
    19
  );
  // 队列还没有内容时不会算出负数下标
  assert.equal(release({ deltaY: -400, elapsedMs: 20, anchorIndex: 0, slideCount: 0 }), 0);
  assert.equal(release({ deltaY: -400, elapsedMs: 20, anchorIndex: 7, slideCount: 3 }), 2);
});

// ---------------------------------------------------------------------------
// 惯性收尾
// ---------------------------------------------------------------------------

test("mid-range swipes also commit on a fast flick, not just a short press", () => {
  // 先把手指搭在屏幕上停一会再甩：按压总时长早就超了，但这明显是一次甩动
  const fast = -SHORTS_PAGER_FLICK_VELOCITY_PX_PER_MS;
  assert.equal(release({ deltaY: -60, elapsedMs: 900, velocityPxPerMs: fast }), 6);
  assert.equal(release({ deltaY: 60, elapsedMs: 900, velocityPxPerMs: -fast }), 4);
  // 速度不够快，仍然回弹
  assert.equal(
    release({ deltaY: -60, elapsedMs: 900, velocityPxPerMs: fast * 0.99 }),
    5
  );
  // 速度方向和位移方向相反（滑过头又回带）：不认这条通路
  assert.equal(release({ deltaY: -60, elapsedMs: 900, velocityPxPerMs: -fast }), 5);
  // 距离仍然是硬门槛，再快也不能低于 20px
  assert.equal(release({ deltaY: -19, elapsedMs: 900, velocityPxPerMs: fast * 10 }), 5);
});

// ---------------------------------------------------------------------------
// 到头 / 到尾的阻尼
// ---------------------------------------------------------------------------

test("the ends give a little instead of freezing solid", () => {
  const bounds = { min: -900, max: 0, viewportHeight: VIEWPORT };
  // 范围内原样通过
  assert.equal(applyShortsPagerEdgeResistance({ value: -450, ...bounds }), -450);
  assert.equal(applyShortsPagerEdgeResistance({ value: 0, ...bounds }), 0);
  assert.equal(applyShortsPagerEdgeResistance({ value: -900, ...bounds }), -900);
  // 越界：能推动，但只有原位移的一小部分
  const pulled = applyShortsPagerEdgeResistance({ value: 100, ...bounds });
  assert.ok(pulled > 0 && pulled < 100);
  const pushed = applyShortsPagerEdgeResistance({ value: -1_000, ...bounds });
  assert.ok(pushed < -900 && pushed > -1_000);
  // 再怎么拽也有上限，画面不会被拉走大半屏
  const limit = VIEWPORT * 0.12;
  assert.equal(applyShortsPagerEdgeResistance({ value: 99_999, ...bounds }), limit);
  assert.equal(
    applyShortsPagerEdgeResistance({ value: -99_999, ...bounds }),
    -900 - limit
  );
  // 视口高度为 0 时退化成硬 clamp，不产生 NaN
  assert.equal(
    applyShortsPagerEdgeResistance({ value: 500, min: -900, max: 0, viewportHeight: 0 }),
    0
  );
});

test("the live track offset is readable from both inline and computed values", () => {
  // 我们自己写进去的内联值
  assert.equal(parseTranslateY("translate3d(0, -240px, 0)"), -240);
  assert.equal(parseTranslateY("translate3d(0px, 37.5px, 0px)"), 37.5);
  assert.equal(parseTranslateY("translateY(-12px)"), -12);
  // 动画进行中只有 computed 能拿到中间值，浏览器给的是矩阵
  assert.equal(parseTranslateY("matrix(1, 0, 0, 1, 0, -123.5)"), -123.5);
  assert.equal(
    parseTranslateY("matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -88, 0, 1)"),
    -88
  );
  // 静止态与异常输入一律当没有位移，绝不能让 NaN 流进滚动位置
  assert.equal(parseTranslateY("none"), 0);
  assert.equal(parseTranslateY(""), 0);
  assert.equal(parseTranslateY(null), 0);
  assert.equal(parseTranslateY(undefined), 0);
  assert.equal(parseTranslateY("matrix(1, 0, 0, 1)"), 0);
  assert.equal(parseTranslateY("matrix(1, 0, 0, 1, 0, abc)"), 0);
  assert.equal(parseTranslateY("rotate(20deg)"), 0);
});

// ---------------------------------------------------------------------------
// 抬手速度采样
// ---------------------------------------------------------------------------

test("release speed comes from the recent sample window, not the whole gesture", () => {
  // 采样不足两个点：无速度可言
  assert.equal(computeShortsPagerVelocity([]), 0);
  assert.equal(computeShortsPagerVelocity([{ y: 10, t: 0 }]), 0);
  // 两点直接求斜率
  assert.equal(
    computeShortsPagerVelocity([
      { y: 100, t: 0 },
      { y: 50, t: 25 },
    ]),
    -2
  );
  // 手势前段先停顿再甩：窗口外的点不能把速度拉平
  const start = 1_000;
  const velocity = computeShortsPagerVelocity([
    { y: 400, t: start },
    { y: 400, t: start + SHORTS_PAGER_VELOCITY_WINDOW_MS + 50 },
    { y: 200, t: start + SHORTS_PAGER_VELOCITY_WINDOW_MS + 150 },
  ]);
  assert.equal(velocity, -2);
  // 同一时间戳的重复采样不产生除零
  assert.equal(
    computeShortsPagerVelocity([
      { y: 10, t: 5 },
      { y: 90, t: 5 },
    ]),
    0
  );
});

// ---------------------------------------------------------------------------
// 锚点定位 / 裁剪偏移
// ---------------------------------------------------------------------------

test("queue trimming carries the in-flight offset into the new coordinates", () => {
  // 正好贴在吸附点上：没有偏移要还原
  assert.equal(
    measureOffsetWithinSlide({
      scrollTop: 1_800,
      slideTop: 1_800,
      viewportHeight: VIEWPORT,
    }),
    0
  );
  // 已经往下滑过锚点 360px，重贴时要原样还回来
  assert.equal(
    measureOffsetWithinSlide({
      scrollTop: 2_160,
      slideTop: 1_800,
      viewportHeight: VIEWPORT,
    }),
    360
  );
  assert.equal(
    measureOffsetWithinSlide({
      scrollTop: 1_600,
      slideTop: 1_800,
      viewportHeight: VIEWPORT,
    }),
    -200
  );
  // 几何异常时夹在一屏内，不会把滚动位置甩飞
  assert.equal(
    measureOffsetWithinSlide({
      scrollTop: 50_000,
      slideTop: 0,
      viewportHeight: VIEWPORT,
    }),
    VIEWPORT
  );
  assert.equal(
    measureOffsetWithinSlide({
      scrollTop: 0,
      slideTop: 50_000,
      viewportHeight: VIEWPORT,
    }),
    -VIEWPORT
  );
  assert.equal(
    measureOffsetWithinSlide({ scrollTop: 10, slideTop: 0, viewportHeight: 0 }),
    0
  );
});

// ---------------------------------------------------------------------------
// 滚轮：一次手势 = 一条视频
// ---------------------------------------------------------------------------

test("wheel deltas are normalised across the three delta modes", () => {
  const viewportHeight = VIEWPORT;
  // 0 = 像素（Chrome 一格约 100）
  assert.equal(normalizeShortsWheelDelta({ deltaY: 100, deltaMode: 0, viewportHeight }), 100);
  // 1 = 行（Firefox 一格 3 行）
  assert.equal(
    normalizeShortsWheelDelta({ deltaY: 3, deltaMode: 1, viewportHeight }),
    3 * SHORTS_WHEEL_LINE_HEIGHT_PX
  );
  // 2 = 页
  assert.equal(
    normalizeShortsWheelDelta({ deltaY: 1, deltaMode: 2, viewportHeight }),
    VIEWPORT
  );
  // 方向保留
  assert.ok(normalizeShortsWheelDelta({ deltaY: -3, deltaMode: 1, viewportHeight }) < 0);
  // 视口高度异常时按 1px 兜底；脏输入不产生 NaN
  assert.equal(normalizeShortsWheelDelta({ deltaY: 2, deltaMode: 2, viewportHeight: 0 }), 2);
  assert.equal(normalizeShortsWheelDelta({ deltaY: NaN, deltaMode: 0, viewportHeight }), 0);
});

function wheelRun(events: Array<{ delta: number; at: number; canStep?: boolean }>) {
  let state = INITIAL_SHORTS_WHEEL_STATE;
  const steps: number[] = [];
  for (const event of events) {
    const decision = resolveShortsWheelStep({
      state,
      deltaPx: event.delta,
      now: event.at,
      canStep: event.canStep ?? true,
    });
    state = decision.state;
    if (decision.step !== 0) steps.push(decision.step);
  }
  return steps;
}

test("small deltas accumulate until they add up to a deliberate scroll", () => {
  // 单个事件不够，累计够了才切
  assert.deepEqual(wheelRun([{ delta: 10, at: 0 }, { delta: 10, at: 10 }]), []);
  assert.deepEqual(
    wheelRun([
      { delta: 10, at: 0 },
      { delta: 10, at: 10 },
      { delta: 10, at: 20 },
    ]),
    [1]
  );
  // 一格鼠标滚轮本身就够
  assert.deepEqual(wheelRun([{ delta: SHORTS_WHEEL_STEP_PX, at: 0 }]), [1]);
  assert.deepEqual(wheelRun([{ delta: -SHORTS_WHEEL_STEP_PX, at: 0 }]), [-1]);
});

test("one continuous wheel gesture only ever moves one video", () => {
  // 触控板一次轻扫：连发大量事件、间隔十几毫秒、尾巴很长
  const flick = Array.from({ length: 60 }, (_, i) => ({ delta: 30, at: i * 12 }));
  assert.deepEqual(wheelRun(flick), [1], "惯性尾巴不该继续翻页");
});

test("a pause between wheel events starts a new gesture", () => {
  const gap = SHORTS_WHEEL_GESTURE_GAP_MS;
  assert.deepEqual(
    wheelRun([
      { delta: 100, at: 0 },
      { delta: 100, at: gap - 1 }, // 仍属同一次手势
      { delta: 100, at: gap - 1 + gap }, // 间隔够了 → 新手势
    ]),
    [1, 1]
  );
  // 累计量也跟着手势重置：跨手势的零碎位移不该攒成一步
  assert.deepEqual(
    wheelRun([
      { delta: 15, at: 0 },
      { delta: 15, at: 1_000 },
      { delta: 15, at: 2_000 },
    ]),
    []
  );
});

test("reversing direction during the transition does not double back or queue a step", () => {
  assert.deepEqual(
    wheelRun([
      { delta: 100, at: 0 },
      { delta: -100, at: 10, canStep: false },
      { delta: -100, at: 20 },
    ]),
    [1]
  );
});

test("decaying inertia and an isolated spike never renew a consumed gesture", () => {
  assert.deepEqual(wheelRun([
    { delta: 100, at: 0 }, { delta: 60, at: 40 }, { delta: 30, at: 80 },
    { delta: 10, at: 120 }, { delta: 3, at: 160 }, { delta: 20, at: 200 },
    { delta: 2, at: 216 }, { delta: 1, at: 232 },
  ]), [1]);
  assert.deepEqual(wheelRun([
    { delta: 100, at: 0 }, { delta: 40, at: 40 }, { delta: -1, at: 80 },
    { delta: 30, at: 96 }, { delta: 25, at: 112 },
  ]), [1], "a tiny reverse wobble must not unlock the original inertia tail");
});

test("a plateau or a brief dip in the inertia tail does not start another swipe", () => {
  const tails = [
    [100, 40, 16, 5, 3, 12, 12, 8, 4, 2],
    [100, 60, 32, 2, 24, 24, 16, 8, 2],
    [100, 60, 32, 2, 24, 28, 16, 8, 2],
  ];
  for (const direction of [1, -1]) {
    for (const deltas of tails) {
      assert.deepEqual(wheelRun(deltas.map((delta, index) => ({
        delta: delta * direction,
        at: index * 16,
      }))), [direction]);
    }
  }
});

test("renewal requires sustained acceleration within a short sampling window", () => {
  assert.deepEqual(wheelRun([
    { delta: 100, at: 0 }, { delta: 8, at: 16 },
    { delta: 3, at: 32 }, { delta: 2, at: 48 },
    { delta: 12, at: 64 }, { delta: 14, at: 80 },
  ]), [1, 1]);
  assert.deepEqual(wheelRun([
    { delta: 100, at: 0 }, { delta: 8, at: 16 },
    { delta: 3, at: 32 }, { delta: 2, at: 48 },
    { delta: 12, at: 64 }, { delta: 14, at: 184 },
  ]), [1]);
});
