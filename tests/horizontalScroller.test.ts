import "./helpers/dom.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { act, fireEvent, render } from "./helpers/dom.ts";
import { useHorizontalScroller } from "../src/lib/useHorizontalScroller.ts";

function Strip() {
  const { ref, overflow } = useHorizontalScroller<HTMLDivElement>({
    activeSelector: ".is-active",
    revealKey: null,
    revealOnResize: true,
  });
  return createElement(
    "div",
    {
      ref,
      "data-testid": "strip",
      "data-start": String(overflow.start),
      "data-end": String(overflow.end),
    },
    createElement("button", { className: "is-active" }, "a")
  );
}

function setupStrip() {
  const view = render(createElement(Strip));
  const strip = view.getByTestId("strip");
  Object.defineProperty(strip, "scrollWidth", { configurable: true, value: 600 });
  Object.defineProperty(strip, "clientWidth", { configurable: true, value: 200 });
  strip.scrollLeft = 0;
  act(() => {
    fireEvent.scroll(strip);
  });
  return strip;
}

function wheel(strip: HTMLElement, init: WheelEventInit) {
  const event = new window.WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  strip.dispatchEvent(event);
  return event.defaultPrevented;
}

test("horizontal scroller reports which edges hide content", () => {
  const strip = setupStrip();
  assert.equal(strip.dataset.start, "false");
  assert.equal(strip.dataset.end, "true");

  strip.scrollLeft = 400;
  act(() => {
    fireEvent.scroll(strip);
  });
  assert.equal(strip.dataset.start, "true");
  assert.equal(strip.dataset.end, "false");
});

test("horizontal scroller maps vertical wheel input to horizontal scrolling", () => {
  const strip = setupStrip();

  assert.equal(wheel(strip, { deltaY: 120 }), true);
  assert.equal(strip.scrollLeft, 120);

  assert.equal(wheel(strip, { deltaY: 3, deltaMode: 1 }), true);
  assert.equal(strip.scrollLeft, 168);

  // Horizontal gestures keep their native behavior.
  assert.equal(wheel(strip, { deltaX: 80, deltaY: 10 }), false);
  assert.equal(strip.scrollLeft, 168);
});

test("horizontal scroller lets the page scroll once the strip hits an edge", () => {
  const strip = setupStrip();

  assert.equal(wheel(strip, { deltaY: -50 }), false);

  strip.scrollLeft = 400;
  assert.equal(wheel(strip, { deltaY: 50 }), false);
  assert.equal(strip.scrollLeft, 400);
});

test("a narrower tag strip reveals the active link without animating", (t) => {
  let resize!: () => void;
  const previous = globalThis.ResizeObserver;
  t.after(() => { globalThis.ResizeObserver = previous; });
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const strip = setupStrip();
  const active = strip.querySelector("button")!;
  active.getBoundingClientRect = () => new window.DOMRect(250, 0, 60, 32);
  strip.style.scrollPaddingInlineEnd = "16px";
  const scrollTo = t.mock.fn();
  strip.scrollTo = scrollTo;

  act(() => resize());
  assert.deepEqual(scrollTo.mock.calls[0].arguments, [{ left: 126, behavior: "auto" }]);
});
