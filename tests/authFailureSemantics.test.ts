import assert from "node:assert/strict";
import test from "node:test";
import {
  SHORTS_VISIT_ID_STORAGE_KEY,
  loadShortsFeedState,
  saveShortsFeedState,
} from "@91/client/shorts";
import { notifySessionCleanup } from "../src/lib/sessionCleanup";
import { ALL_SHORTS_FEED_MODES } from "../src/lib/shortsFeedModes";

test("cold-start notifySessionCleanup clears persisted shorts bookmarks without lazy data modules loaded", (t) => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  });
  t.after(() => {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  for (const mode of ALL_SHORTS_FEED_MODES) {
    saveShortsFeedState({ feedToken: `stale-${mode}`, cursor: 3 }, mode);
  }
  storage.set(SHORTS_VISIT_ID_STORAGE_KEY, "stale-legacy-visit");

  notifySessionCleanup();

  assert.equal(storage.has(SHORTS_VISIT_ID_STORAGE_KEY), false);
  for (const mode of ALL_SHORTS_FEED_MODES) {
    assert.deepEqual(loadShortsFeedState(mode), { feedToken: "", cursor: 0 });
  }
});
