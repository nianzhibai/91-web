import { act, render } from "./helpers/dom";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";
import { createElement } from "react";
import { VideoGrid } from "../src/components/VideoGrid.tsx";
import { FOUR_COLUMN_GRID_QUERY, SINGLE_COLUMN_GRID_QUERY } from "../src/lib/responsive.ts";

test("cards and placeholders use the virtual grid breakpoints", () => {
  const css = readFileSync(new URL("../src/styles/video-card.css", import.meta.url), "utf8");
  const styles = postcss.parse(css);
  for (const selector of [".video-grid", ".video-grid-loading"]) {
    const tracks: Record<string, string> = {};
    styles.walkRules((rule) => {
      if (!rule.selectors.includes(selector)) return;
      const query = rule.parent?.type === "atrule" ? rule.parent.params : "default";
      rule.walkDecls("grid-template-columns", (decl) => {
        tracks[query] = decl.value;
      });
    });
    assert.deepEqual(tracks, {
      default: "repeat(3, minmax(0, 1fr))",
      [FOUR_COLUMN_GRID_QUERY]: "repeat(4, minmax(0, 1fr))",
      [SINGLE_COLUMN_GRID_QUERY]: "minmax(0, 1fr)",
    });
  }
});

test("resizing the loading grid keeps only complete rows", (t) => {
  const mobile = window.matchMedia(SINGLE_COLUMN_GRID_QUERY);
  const desktop = window.matchMedia(FOUR_COLUMN_GRID_QUERY);
  const matchMedia = window.matchMedia;
  t.mock.method(window, "matchMedia", (query: string) =>
    [mobile, desktop].find(list => list.media === query) ?? matchMedia(query)
  );
  const resize = (list: MediaQueryList, matches: boolean) => {
    Object.assign(list, { matches });
    act(() => { list.dispatchEvent(new Event("change")); });
  };

  // With 19 items, each column count gives a distinct number of visible cards.
  const view = render(createElement(VideoGrid, { videos: [], loading: true, skeletonCount: 19 }));
  const count = () => view.getByRole("status").childElementCount;
  assert.equal(count(), 18);
  resize(mobile, true);
  assert.equal(count(), 19);
  resize(mobile, false);
  resize(desktop, true);
  assert.equal(count(), 16);
});
