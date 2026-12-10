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
