import assert from "node:assert/strict";
import test from "node:test";
import {
  SHORTS_PAGER_SETTLE_FALLBACK_MS,
  createShortsSwipePager,
  parseTranslateY,
  type ShortsPagerGestureEnd,
} from "../src/shorts/useShortsSwipePager";
import { SHORTS_SYSTEM_GESTURE_TOP_PX } from "../src/shorts/gestureBoundary";
import { SHORTS_WHEEL_SETTLE_MS } from "../src/shorts/wheelGesture";

// 事件序列级别的回归测试：判定公式已经在 shortsSwipePager.test.ts 里单独覆盖，
// 这里验证把它们串起来的状态机——跟手位移、方向让路、多指中断、点击是否被吞，
// 以及 transform → scrollTop 的落点提交在各种打断下还对不对。
//
// 坐标模型（与实现一致）：手势 / 动画进行中 scrollTop 不动，位移全部记在轨道
// 的 translateY 上；等效滚动位置恒为 scrollTop - translate。落点提交时把位移
// 写回 scrollTop 并清掉 transform。

const SLIDE_HEIGHT = 900;
const PRIMARY_POINTER = 1;
const SECOND_POINTER = 2;

type TouchPoint = { clientX: number; clientY: number };

type Harness = ReturnType<typeof createHarness>;
type HarnessOptions = {
  slideCount?: number;
  usesDocumentScroll?: boolean;
  viewportTop?: number;
};

function createHarness(options?: HarnessOptions) {
  const slideCount = options?.slideCount ?? 6;
  const usesDocumentScroll = options?.usesDocumentScroll ?? false;
  let documentScrollTop = 0;
  let clock = 1_000;
  let nextFrameId = 1;
  let nextTimerId = 1;
  const frames = new Map<number, (now: number) => void>();
  const timers = new Map<number, { at: number; run: () => void }>();
  const rootListeners = new Map<string, (event: unknown) => void>();
  const windowListeners = new Map<string, (event: unknown) => void>();
  const documentListeners = new Map<string, (event: unknown) => void>();
  const trackListeners = new Map<string, Set<(event: unknown) => void>>();

  /**
   * 动画进行中，内联 transform 记的是终点值，屏幕上是中间值。
   * override 非 null 时代表"transition 正在跑"，几何按它算。
   */
  let liveTranslateOverride: number | null = null;

  const trackStyle = {
    _transform: "",
    _transition: "",
    _willChange: "",
    get transform() {
      return this._transform;
    },
    set transform(value: string) {
      this._transform = value;
      transformWrites.push(value);
    },
    get transition() {
      return this._transition;
    },
    set transition(value: string) {
      this._transition = value;
      // transition 关掉时屏幕上立刻等于内联值，不再有中间态。
      if (value === "" || value === "none") liveTranslateOverride = null;
    },
    get willChange() {
      return this._willChange;
    },
    set willChange(value: string) {
      this._willChange = value;
    },
  };

  const inlineTranslate = () => parseTranslateY(trackStyle.transform);
  const visualTranslate = () => liveTranslateOverride ?? inlineTranslate();

  /** 每次写入 transform 的历史，用来验证 FLIP 的补偿值确实落到了样式上。 */
  const transformWrites: string[] = [];

  const track = {
    style: trackStyle,
    getBoundingClientRect: () => {
      return { top: -readScrollTop() + visualTranslate() };
    },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      if (!trackListeners.has(type)) trackListeners.set(type, new Set());
      trackListeners.get(type)!.add(handler);
    },
    removeEventListener: (type: string, handler: (event: unknown) => void) => {
      trackListeners.get(type)?.delete(handler);
    },
  };

  const slides: Array<{
    dataset: { index: string };
    isConnected: boolean;
    getBoundingClientRect: () => { top: number };
  }> = [];
  for (let index = 0; index < slideCount; index += 1) {
    const slide = {
      dataset: { index: String(index) },
      isConnected: true,
      getBoundingClientRect: () => ({
        top:
          slides.indexOf(slide) * SLIDE_HEIGHT -
          readScrollTop() +
          visualTranslate(),
      }),
    };
    slides.push(slide);
  }

  const capturedPointers: number[] = [];
  const root = {
    scrollTop: 0,
    clientHeight: SLIDE_HEIGHT,
    setPointerCapture: (id: number) => { capturedPointers.push(id); },
    releasePointerCapture: () => undefined,
    scrollHeight: slideCount * SLIDE_HEIGHT,
    getBoundingClientRect: () => ({ top: 0 }),
    querySelectorAll: () => slides,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      rootListeners.set(type, handler);
    },
    removeEventListener: (type: string) => {
      rootListeners.delete(type);
    },
  };

  const readScrollTop = () =>
    usesDocumentScroll ? documentScrollTop : root.scrollTop;

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalPerformance = Object.getOwnPropertyDescriptor(
    globalThis,
    "performance"
  );

  function define(name: string, value: unknown) {
    Object.defineProperty(globalThis, name, {
      value,
      configurable: true,
      writable: true,
    });
  }

  function restore(name: string, descriptor: PropertyDescriptor | undefined) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
  }

  const fakeWindow = {
    innerHeight: SLIDE_HEIGHT,
    visualViewport: { offsetTop: options?.viewportTop ?? 0 },
    get scrollY() {
      return documentScrollTop;
    },
    scrollTo: (_left: number, top: number) => {
      documentScrollTop = top;
    },
    // 浏览器给的是矩阵形式，实现必须认得
    getComputedStyle: () => ({
      transform:
        liveTranslateOverride !== null
          ? `matrix(1, 0, 0, 1, 0, ${liveTranslateOverride})`
          : trackStyle.transform || "none",
    }),
    requestAnimationFrame: (callback: (now: number) => void) => {
      const id = nextFrameId++;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      frames.delete(id);
    },
    setTimeout: (run: () => void, delay: number) => {
      const id = nextTimerId++;
      timers.set(id, { at: clock + delay, run });
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      windowListeners.set(type, handler);
    },
    removeEventListener: (type: string) => {
      windowListeners.delete(type);
    },
  };

  define("window", fakeWindow);
  define("document", {
    documentElement: { scrollHeight: root.scrollHeight },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      documentListeners.set(type, handler);
    },
    removeEventListener: (type: string) => {
      documentListeners.delete(type);
    },
  });
  define("performance", { now: () => clock });

  let anchorIndex = 0;
  let gestureActive = false;
  let gestureEndReason: ShortsPagerGestureEnd | undefined;
  const pager = createShortsSwipePager({
    root: root as unknown as HTMLElement,
    track: track as unknown as HTMLElement,
    usesDocumentScroll,
    onGestureActiveChange: (active, endReason) => {
      gestureActive = active;
      if (!active) gestureEndReason = endReason;
    },
    getAnchorSlide: () =>
      (slides[anchorIndex] ?? null) as unknown as HTMLElement | null,
  });

  const prevented = { touchmove: 0, touchend: 0 };

  function fire(type: string, event: Record<string, unknown>) {
    const handler = rootListeners.get(type);
    assert.ok(handler, `${type} listener should be registered`);
    handler({
      cancelable: true,
      preventDefault: () => {
        if (type === "pointermove") prevented.touchmove += 1;
        if (type === "pointerup") prevented.touchend += 1;
      },
      ...event,
    });
  }

  function point(x: number, y: number) {
    return { clientX: x, clientY: y };
  }

  return {
    root,
    track,
    slides,
    capturedPointers,
    prevented,
    get gestureActive() { return gestureActive; },
    get gestureEndReason() { return gestureEndReason; },
    get clock() {
      return clock;
    },
    get pendingFrames() {
      return frames.size;
    },
    /** 内联 transform 上的位移（动画进行中是终点值）。 */
    get translate() {
      return inlineTranslate();
    },
    /** 屏幕上此刻的位移。 */
    get visualTranslate() {
      return visualTranslate();
    },
    get transitionSpec() {
      return trackStyle.transition;
    },
    get willChange() {
      return trackStyle.willChange;
    },
    get transformStyle() {
      return trackStyle.transform;
    },
    get transformWrites() {
      return [...transformWrites];
    },
    /** 落点动画是否在等 transitionend。 */
    get awaitingTransition() {
      return (trackListeners.get("transitionend")?.size ?? 0) > 0;
    },
    /** 从 `transform 300ms ...` 里取出时长。 */
    get settleDurationMs() {
      const match = /transform (\d+)ms/.exec(trackStyle.transition);
      return match ? Number(match[1]) : 0;
    },
    setAnchorIndex(index: number) {
      anchorIndex = index;
    },
    /** 模拟动画跑到中途：屏幕上的位移停在 px。 */
    setLiveTranslate(px: number) {
      liveTranslateOverride = px;
    },
    /** 模拟 transition 正常跑完。 */
    endTransition(propertyName = "transform") {
      liveTranslateOverride = null;
      const handlers = [...(trackListeners.get("transitionend") ?? [])];
      for (const handler of handlers) handler({ target: track, propertyName });
    },
    /** 模拟一个从子元素冒泡上来、或别的属性的 transitionend。 */
    fireForeignTransitionEnd(options: { fromChild?: boolean; property?: string }) {
      const handlers = [...(trackListeners.get("transitionend") ?? [])];
      for (const handler of handlers) {
        handler({
          target: options.fromChild ? slides[0] : track,
          propertyName: options.property ?? "transform",
        });
      }
    },
    /** 模拟长会话队列裁剪：砍掉队首 n 条，并按实现的方式重贴 scrollTop。 */
    trimLeading(count: number) {
      slides.splice(0, count);
      root.scrollHeight -= count * SLIDE_HEIGHT;
      root.scrollTop -= count * SLIDE_HEIGHT;
    },
    tick(ms: number) {
      clock += ms;
    },
    advance(ms: number) {
      clock += ms;
      const due = [...frames.entries()];
      frames.clear();
      for (const [, callback] of due) callback(clock);
      for (const [id, timer] of [...timers.entries()]) {
        if (timer.at <= clock) {
          timers.delete(id);
          timer.run();
        }
      }
    },
    clickGuardActive() {
      return rootListeners.has("click");
    },
    fireClick() {
      const handler = rootListeners.get("click");
      if (!handler) return false;
      let swallowed = false;
      handler({
        stopPropagation: () => {
          swallowed = true;
        },
        preventDefault: () => undefined,
      });
      return swallowed;
    },
    /** 主指针按下。pointerType 默认 touch，测鼠标时显式传 mouse。 */
    pointerDown(
      x: number,
      y: number,
      options?: { target?: unknown; pointerType?: string; button?: number; id?: number }
    ) {
      fire("pointerdown", {
        pointerId: options?.id ?? PRIMARY_POINTER,
        pointerType: options?.pointerType ?? "touch",
        button: options?.button ?? 0,
        ...point(x, y),
        target: options?.target ?? null,
      });
    },
    pointerMove(x: number, y: number, id = PRIMARY_POINTER) {
      fire("pointermove", { pointerId: id, ...point(x, y) });
    },
    pointerUp(x: number, y: number, id = PRIMARY_POINTER) {
      fire("pointerup", { pointerId: id, ...point(x, y) });
    },
    pointerCancel(id = PRIMARY_POINTER) {
      fire("pointercancel", { pointerId: id });
    },
    /** 容器发出一次 scroll 事件（外力挪动了滚动位置）。 */
    scroll() {
      const listeners = usesDocumentScroll ? windowListeners : rootListeners;
      const handler = listeners.get("scroll");
      assert.ok(handler, "scroll listener should be registered");
      handler({});
    },
    get scrollTop() {
      return readScrollTop();
    },
    setExternalScrollTop(value: number) {
      if (usesDocumentScroll) documentScrollTop = value;
      else root.scrollTop = value;
    },
    /** 一次 wheel 事件。deltaY 正 = 向下滚 = 看下一条。 */
    wheel(
      deltaY: number,
      options?: { deltaX?: number; deltaMode?: number; ctrlKey?: boolean; target?: unknown }
    ) {
      fire("wheel", {
        deltaY,
        deltaX: options?.deltaX ?? 0,
        deltaMode: options?.deltaMode ?? 0,
        ctrlKey: options?.ctrlKey ?? false,
        target: options?.target ?? null,
      });
    },
    /**
     * 拖动途中第二根手指落下。多指判定现在发生在 pointerdown 上（而不是
     * 像 touch 事件那样靠 touches.length），语义更直接。
     */
    secondFingerDownAt(points: TouchPoint[]) {
      const second = points[points.length - 1];
      fire("pointerdown", {
        pointerId: SECOND_POINTER,
        pointerType: "touch",
        button: 0,
        clientX: second.clientX,
        clientY: second.clientY,
        target: null,
      });
    },
    resize() {
      const handler = windowListeners.get("resize");
      assert.ok(handler, "resize listener should be registered");
      handler({});
    },
    /** 程序化翻页（键盘、翻页按钮、连播、隐藏后跳下一条）。 */
    goTo(index: number) {
      return pager.goTo(slides[index] as unknown as HTMLElement);
    },
    blur() {
      const handler = windowListeners.get("blur");
      assert.ok(handler, "blur listener should be registered");
      handler({});
    },
    hasListeners() {
      return rootListeners.size > 0 || windowListeners.size > 0 || documentListeners.size > 0;
    },
    destroy() {
      pager.destroy();
      restore("window", originalWindow);
      restore("document", originalDocument);
      restore("performance", originalPerformance);
    },
  };
}

function withHarness(
  run: (harness: Harness) => void,
  options?: HarnessOptions
) {
  const harness = createHarness(options);
  try {
    run(harness);
  } finally {
    harness.destroy();
  }
}

/** 一次干净的快速上滑（切下一条）。 */
function flickToNext(h: Harness, fromY = 700) {
  h.pointerDown(200, fromY);
  h.tick(16);
  h.pointerMove(200, fromY - 30);
  h.tick(16);
  h.pointerMove(200, fromY - 60);
  h.pointerUp(200, fromY - 60);
}

// ---------------------------------------------------------------------------
// 跟手：位移记在轨道上，scrollTop 全程不动
// ---------------------------------------------------------------------------

test("the feed follows the finger one to one once the direction is settled", () => {
  withHarness((h) => {
    h.pointerDown(200, 700);
    // 未过方向判定阈值前不动，长按倍速 / 点击仍有机会成立
    h.tick(16);
    h.pointerMove(200, 692);
    assert.equal(h.translate, 0);
    assert.equal(h.prevented.touchmove, 0);

    // 判定成立的那一帧把阈值位移归零，画面不会突然跳 12px
    h.tick(16);
    h.pointerMove(200, 680);
    assert.equal(h.translate, 0);
    assert.equal(h.prevented.touchmove, 1);
    // 接管后才提升合成层，静止时不留
    assert.equal(h.willChange, "transform");

    // 之后逐像素跟手
    h.tick(16);
    h.pointerMove(200, 600);
    assert.equal(h.translate, -80);
    h.tick(16);
    h.pointerMove(200, 640);
    assert.equal(h.translate, -40);

    // 全程 scrollTop 不动：IntersectionObserver 之外的几何都还在原位
    assert.equal(h.root.scrollTop, 0);
  });
});

// ---------------------------------------------------------------------------
// 松手判定与落点提交
// ---------------------------------------------------------------------------

test("a quick flick commits the position immediately, then animates into it", () => {
  withHarness((h) => {
    flickToNext(h);
    // 竖滑吞掉浏览器补发的合成 click，否则会被当成单击而暂停视频
    assert.equal(h.prevented.touchend, 1);

    // 关键：位置在松手当场就落到 scrollTop 上了，IntersectionObserver
    // 立刻能判出新的活跃屏，下一条视频不必等动画走完才起播
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);

    // 画面靠轨道上的反向补偿保持连续，再动画归零
    const writes = h.transformWrites;
    // 松手时手指已经把画面拉走 30px，补偿量 = 30 + 900
    assert.ok(
      writes.includes("translate3d(0, 870px, 0)"),
      `FLIP compensation missing: ${writes.join(" | ")}`
    );
    assert.equal(writes[writes.length - 1], "translate3d(0, 0px, 0)");
    assert.ok(h.awaitingTransition);
    assert.equal(h.willChange, "transform");
    assert.match(h.transitionSpec, /^transform \d+ms cubic-bezier/);

    h.endTransition();
    // 收尾只是摘掉合成层提示，位置早就定了
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.equal(h.transformStyle, "");
    assert.equal(h.willChange, "");
    assert.equal(h.awaitingTransition, false);
  });
});

test("a slow short drag bounces back to the current video", () => {
  withHarness((h) => {
    h.pointerDown(200, 700);
    h.tick(16);
    h.pointerMove(200, 680);
    h.tick(400);
    h.pointerMove(200, 660);
    assert.equal(h.translate, -20);
    h.pointerUp(200, 660);
    h.endTransition();
    assert.equal(h.root.scrollTop, 0);
    assert.equal(h.translate, 0);
  });
});

test("a lost transitionend cannot strand the feed between two videos", () => {
  withHarness((h) => {
    flickToNext(h);
    const duration = h.settleDurationMs;
    assert.ok(duration > 0);
    // 标签页切走 / 合成器丢事件：transitionend 永远不来。位置本来就已经
    // 落定，这里只验证兜底定时器把合成层提示也收干净了
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    h.advance(duration + SHORTS_PAGER_SETTLE_FALLBACK_MS);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.equal(h.transformStyle, "");
    assert.equal(h.willChange, "");
    assert.equal(h.awaitingTransition, false);
  });
});

test("a transitionend from a child or another property is ignored", () => {
  withHarness((h) => {
    flickToNext(h);
    // 子元素冒泡上来的、或别的属性的 transitionend 不能把动画提前掐掉——
    // 那会让画面在半路瞬移到落点
    h.fireForeignTransitionEnd({ fromChild: true });
    assert.ok(h.awaitingTransition, "child bubble must not end the motion");
    assert.equal(h.willChange, "transform");
    h.fireForeignTransitionEnd({ property: "opacity" });
    assert.ok(h.awaitingTransition, "other properties must not end the motion");

    h.endTransition();
    assert.equal(h.awaitingTransition, false);
    assert.equal(h.willChange, "");
  });
});

// ---------------------------------------------------------------------------
// 手势兼容
// ---------------------------------------------------------------------------

test("horizontal seeking on the video keeps the feed completely still", () => {
  withHarness((h) => {
    h.pointerDown(200, 700);
    h.tick(16);
    h.pointerMove(260, 706);
    h.tick(16);
    h.pointerMove(400, 712);
    assert.equal(h.translate, 0);
    assert.equal(h.root.scrollTop, 0);
    // 没有接管就不能挡掉默认行为，也不能吞掉这次点击
    assert.equal(h.prevented.touchmove, 0);
    h.pointerUp(400, 712);
    assert.equal(h.prevented.touchend, 0);
    assert.equal(h.awaitingTransition, false);
    // 轨道上不能留下任何合成层提示
    assert.equal(h.willChange, "");
  });
});

test("touches that start on the progress bar never page the feed", () => {
  withHarness((h) => {
    const progress = {
      closest: (selector: string) =>
        selector === "[data-shorts-no-swipe]" ? progress : null,
    };
    h.pointerDown(200, 700, { target: progress });
    h.tick(16);
    h.pointerMove(200, 400);
    assert.equal(h.translate, 0);
    h.pointerUp(200, 400);
    assert.equal(h.prevented.touchend, 0);
  });
});

test("a second finger hands the gesture back and snaps to the nearest video", () => {
  withHarness((h) => {
    h.pointerDown(200, 800);
    h.tick(16);
    h.pointerMove(200, 780);
    h.tick(16);
    h.pointerMove(200, 200);
    assert.equal(h.translate, -580);
    assert.equal(h.gestureActive, true);

    h.secondFingerDownAt([
      { clientX: 200, clientY: 200 },
      { clientX: 260, clientY: 400 },
    ]);
    assert.equal(h.gestureActive, false);
    h.endTransition();
    // 等效位置 580 更靠近下一屏（900）而不是当前屏（0）
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);

    // 交出去之后的移动完全不再影响位移
    h.pointerMove(200, 100);
    assert.equal(h.translate, 0);
  });
});

test("a cancelled touch rolls back even after dragging past the neighbouring midpoint", () => {
  withHarness((h) => {
    h.pointerDown(200, 800);
    h.tick(16);
    h.pointerMove(200, 780);
    h.tick(16);
    h.pointerMove(200, 100);
    assert.equal(h.translate, -680);
    h.pointerCancel();
    assert.equal(h.gestureActive, false);
    assert.equal(h.gestureEndReason, "cancel");
    assert.equal(h.awaitingTransition, false);
    assert.equal(h.root.scrollTop, 0);
    h.endTransition();
    assert.equal(h.root.scrollTop, 0);
    assert.equal(h.translate, 0);
  });
});

test("cancellation after queue trimming restores the same starting video node", () => {
  withHarness(h => {
    h.root.scrollTop = SLIDE_HEIGHT * 4;
    h.pointerDown(200, 100);
    h.tick(16);
    h.pointerMove(200, 130);
    h.tick(16);
    h.pointerMove(200, 800);
    h.trimLeading(2);
    h.pointerCancel();
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
    assert.equal(h.transformStyle, "");
    assert.equal(h.gestureEndReason, "cancel");
  });
});

test("touches starting at the visible top edge never become page swipes", () => {
  for (const viewportTop of [0, 40]) {
    for (const startY of [0, SHORTS_SYSTEM_GESTURE_TOP_PX]) {
      withHarness(h => {
        h.root.scrollTop = SLIDE_HEIGHT * 2;
        h.pointerDown(200, viewportTop + startY);
        h.tick(16);
        h.pointerMove(200, 100);
        h.tick(16);
        h.pointerMove(200, 700);
        h.pointerUp(200, 700);
        assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
        assert.equal(h.transformWrites.length, 0);
        assert.equal(h.gestureActive, false);
        assert.deepEqual(h.capturedPointers, []);
        assert.deepEqual(h.prevented, { touchmove: 0, touchend: 0 });
        assert.equal(h.clickGuardActive(), false);

        // 正常区域的下一次滑动仍能切屏。
        flickToNext(h);
        h.endTransition();
        assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 3);
      }, { viewportTop });
    }
  }
});

test("blur rolls back an unfinished swipe and clears pointers with missing end events", () => {
  withHarness(h => {
    h.pointerDown(200, 800);
    h.tick(16);
    h.pointerMove(200, 780);
    h.tick(16);
    h.pointerMove(200, 100);
    h.blur();
    h.pointerMove(200, 50);
    assert.equal(h.gestureActive, false);
    assert.equal(h.gestureEndReason, "cancel");
    assert.equal(h.awaitingTransition, false);
    h.endTransition();
    assert.equal(h.root.scrollTop, 0);
    assert.equal(h.translate, 0);

    // 第一根手指没有发来 up/cancel，恢复后新指针也应正常工作。
    h.pointerDown(200, 700, { id: SECOND_POINTER });
    h.tick(16);
    h.pointerMove(200, 670, SECOND_POINTER);
    h.tick(16);
    h.pointerMove(200, 620, SECOND_POINTER);
    h.pointerUp(200, 620, SECOND_POINTER);
    h.endTransition();
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
  });
});

// ---------------------------------------------------------------------------
// 连续滑动 / 打断
// ---------------------------------------------------------------------------

test("grabbing a flying slide freezes it at the frame it is actually on", () => {
  withHarness((h) => {
    flickToNext(h, 800);
    // 补偿量从 870 动画归零；此刻画面走到一半，还剩 400
    h.setLiveTranslate(400);

    h.pointerDown(200, 500);
    // 内联值被改写成当前这一帧的位置，不会瞬移到终点
    assert.equal(h.translate, 400);
    assert.equal(h.transitionSpec, "none");
    assert.equal(h.awaitingTransition, false);

    // 接着再甩一把。等效位置 900-400=500 已经更靠近第 1 屏，
    // 所以这一下是从第 1 屏再前进一屏——连甩两次走两屏，不会卡住
    h.tick(16);
    h.pointerMove(200, 470);
    h.tick(16);
    h.pointerMove(200, 440);
    h.pointerUp(200, 440);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
    h.endTransition();
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
    assert.equal(h.transformStyle, "");
  });
});

test("tapping to stop a flying slide still lands on a video", () => {
  withHarness((h) => {
    flickToNext(h, 800);
    h.setLiveTranslate(400);

    h.pointerDown(200, 500);
    h.tick(40);
    h.pointerUp(200, 500);
    // 这一下只是"停住"，不该被当成单击去暂停视频
    assert.equal(h.prevented.touchend, 2);
    h.endTransition();
    // 等效位置 500 更靠近第 1 屏，就近吸附过去，不会卡在两屏之间
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.equal(h.transformStyle, "");
  });
});

// ---------------------------------------------------------------------------
// 与队列裁剪 / 视口变化共存
// ---------------------------------------------------------------------------

test("a queue trim mid-flight lands on the same video, in new coordinates", () => {
  withHarness((h) => {
    h.root.scrollTop = SLIDE_HEIGHT * 3;
    flickToNext(h, 800);
    assert.ok(h.awaitingTransition);

    // 裁掉队首 2 条：坐标系整体上移，画面位置不变
    h.trimLeading(2);
    h.endTransition();

    // 目标仍是原来那条视频，只是它现在的偏移少了 2 屏
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
    assert.equal(h.translate, 0);
  });
});

test("programmatic navigation uses the step animation and never retargets one in flight", () => {
  withHarness((h) => {
    assert.equal(h.goTo(1), true);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.equal(h.settleDurationMs, SHORTS_WHEEL_SETTLE_MS);

    // 连按两下 ↓：第二下落在动画途中，不能从中间位置再起一段。
    h.setLiveTranslate(SLIDE_HEIGHT * 0.5);
    const writes = h.transformWrites;
    assert.equal(h.goTo(2), false);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.deepEqual(h.transformWrites, writes);

    h.endTransition();
    assert.equal(h.goTo(2), true);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT * 2);
  });
});

test("a resize mid-flight drops the stale target and realigns", () => {
  withHarness((h) => {
    h.setAnchorIndex(0);
    flickToNext(h, 800);
    h.setLiveTranslate(-400);
    h.resize();
    // 尺寸变了，按旧尺寸算的终点作废；当前屏被拉回吸附点
    assert.equal(h.root.scrollTop, 0);
    assert.equal(h.translate, 0);
    assert.equal(h.awaitingTransition, false);
  });
});

// ---------------------------------------------------------------------------
// 合成 click 兜底
// ---------------------------------------------------------------------------

test("the click a vertical swipe leaves behind never pauses the video", () => {
  withHarness((h) => {
    assert.equal(h.clickGuardActive(), false);
    flickToNext(h);
    assert.equal(h.clickGuardActive(), true);
    assert.equal(h.fireClick(), true);
    // 只吞一次，之后立刻恢复
    assert.equal(h.clickGuardActive(), false);
  });
});

test("a deliberate tap right after a swipe still reaches the video", () => {
  withHarness((h) => {
    flickToNext(h);
    assert.equal(h.clickGuardActive(), true);
    // 用户重新按下：守卫立即失效，这一下轻点的 click 能原样穿过去
    h.pointerDown(200, 500);
    assert.equal(h.clickGuardActive(), false);
    assert.equal(h.fireClick(), false);
  });
});

// ---------------------------------------------------------------------------
// 卸载
// ---------------------------------------------------------------------------

test("tearing down mid-drag writes the finger offset back to scrollTop", () => {
  const harness = createHarness();
  harness.pointerDown(200, 800);
  harness.tick(16);
  harness.pointerMove(200, 780);
  harness.tick(16);
  harness.pointerMove(200, 600);
  assert.equal(harness.translate, -180);
  // 手指还按着就被卸载：跟手位移必须落回 scrollTop，不能凭空丢掉
  harness.destroy();
  assert.equal(harness.root.scrollTop, 180);
  assert.equal(harness.transformStyle, "");
});

// ---------------------------------------------------------------------------
// 滚轮：一次手势 = 一条视频，整段过渡不被连续输入打断
// ---------------------------------------------------------------------------

test("one wheel notch advances exactly one video", () => {
  withHarness((h) => {
    h.wheel(100);
    // 走的是和拖拽完全相同的 FLIP 落点：位置当场提交，再补一段动画
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.equal(h.settleDurationMs, SHORTS_WHEEL_SETTLE_MS);
    assert.equal(h.transitionSpec, `transform ${SHORTS_WHEEL_SETTLE_MS}ms ease`);
    h.endTransition();
    assert.equal(h.transformStyle, "");
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
  });
});

test("wheel input cannot restart or retarget an unfinished transition", () => {
  withHarness((h) => {
    h.wheel(100);
    h.setLiveTranslate(SLIDE_HEIGHT * 0.8);
    const writes = h.transformWrites;
    h.tick(150);
    h.wheel(100);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.deepEqual(h.transformWrites, writes, "the current animation must finish intact");

    h.setLiveTranslate(SLIDE_HEIGHT * 0.2);
    h.tick(150);
    h.wheel(100);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    assert.deepEqual(h.transformWrites, writes);
  });
});

test("pinch zoom keeps its own wheel, everything else is taken over", () => {
  withHarness((h) => {
    // Ctrl+滚轮是浏览器缩放，不能抢
    h.wheel(300, { ctrlKey: true });
    assert.equal(h.root.scrollTop, 0);

    // 进度条上的滚轮**必须**被接管。data-shorts-no-swipe 是给拖拽用的
    // （进度条要吃掉整根手指），滚轮不该认它——漏掉一处 preventDefault，
    // 原生滚动就从那里溜出去，而吸附已经关了，画面会停在两条视频中间。
    const progress = {
      closest: (selector: string) =>
        selector === "[data-shorts-no-swipe]" ? progress : null,
    };
    h.tick(500);
    h.wheel(300, { target: progress });
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
  });
});

// ---------------------------------------------------------------------------
// 兜底不变量：静止时绝不停在两条视频之间
// ---------------------------------------------------------------------------

test("document scroll drift is observed and corrected on the viewport", () => {
  const harness = createHarness({ usesDocumentScroll: true });
  try {
    harness.setExternalScrollTop(SLIDE_HEIGHT + 137);
    harness.scroll();
    assert.equal(harness.scrollTop, SLIDE_HEIGHT + 137);

    harness.advance(200);
    assert.equal(harness.scrollTop, SLIDE_HEIGHT);
    harness.endTransition();
  } finally {
    harness.destroy();
  }
  // 清理也必须使用同一个宿主，否则每次重进短视频页都会泄漏一个监听器。
  assert.equal(harness.hasListeners(), false);
});

test("the guard never fights an animation or a finger", () => {
  withHarness((h) => {
    // 落点动画进行中：scrollTop 本来就已经在目标上，守卫不能插手
    h.wheel(100);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);
    h.scroll();
    h.advance(200);
    assert.equal(h.root.scrollTop, SLIDE_HEIGHT);

    // 手指拖动中：位移记在 transform 上，scrollTop 不动，同样不能插手
    h.endTransition();
    h.tick(500);
    h.pointerDown(200, 800);
    h.tick(16);
    h.pointerMove(200, 780);
    h.tick(16);
    h.pointerMove(200, 600);
    const dragged = h.translate;
    h.scroll();
    h.advance(200);
    assert.equal(h.translate, dragged);
  });
});
