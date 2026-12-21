import assert from "node:assert/strict";
import test from "node:test";

import {
  readListingSort,
  withListingNavigation,
  withListingSort,
} from "../src/lib/listingSearchParams.ts";

test("listing sort is restored from the URL after returning from a video", () => {
  assert.equal(readListingSort(new URLSearchParams("sort=latest")), "latest");
  assert.equal(readListingSort(new URLSearchParams("sort=recent")), "recent");
  assert.equal(readListingSort(new URLSearchParams("sort=hot")), "hot");
  assert.equal(readListingSort(new URLSearchParams("sort=relevance")), "hot");
  assert.equal(readListingSort(new URLSearchParams("q=舞蹈")), "relevance");
  assert.equal(readListingSort(new URLSearchParams("q=舞蹈&sort=relevance")), "relevance");
  assert.equal(readListingSort(new URLSearchParams("q=舞蹈&sort=hot")), "hot");
  assert.equal(readListingSort(new URLSearchParams("sort=unknown")), "hot");
  assert.equal(readListingSort(new URLSearchParams()), "hot");
});

test("search navigation clears the current tag and preserves sort while resetting the page", () => {
  const original = new URLSearchParams(
    "q=旧关键字&tag=推荐&sort=recent&page=8"
  );
  const next = withListingNavigation(original, {
    q: "新关键字",
    tag: null,
    page: 1,
  });

  assert.equal(next.get("q"), "新关键字");
  assert.equal(next.get("tag"), null);
  assert.equal(next.get("sort"), "recent");
  assert.equal(next.get("page"), null);

  const cleared = withListingNavigation(original, { q: null, page: 1 });
  assert.equal(cleared.get("q"), null);
  assert.equal(cleared.get("tag"), "推荐");
  assert.equal(cleared.get("sort"), "recent");
});

test("listing sort URL updates preserve filters and omit the default", () => {
  const withoutKeyword = new URLSearchParams("tag=推荐");
  const latestNoKeyword = withListingSort(withoutKeyword, "latest");
  assert.equal(latestNoKeyword.get("tag"), "推荐");
  assert.equal(latestNoKeyword.get("sort"), "latest");
  assert.equal(withListingSort(latestNoKeyword, "hot").get("sort"), null);
  assert.equal(withListingSort(latestNoKeyword, "relevance").get("sort"), null);

  const original = new URLSearchParams("q=舞蹈&tag=推荐");

  const latest = withListingSort(original, "latest");
  assert.equal(latest.get("q"), "舞蹈");
  assert.equal(latest.get("tag"), "推荐");
  assert.equal(latest.get("sort"), "latest");
  assert.equal(original.get("sort"), null, "the current location must not be mutated");

  const hot = withListingSort(latest, "hot");
  assert.equal(hot.get("q"), "舞蹈");
  assert.equal(hot.get("tag"), "推荐");
  assert.equal(hot.get("sort"), "hot");

  const relevance = withListingSort(hot, "relevance");
  assert.equal(relevance.get("q"), "舞蹈");
  assert.equal(relevance.get("tag"), "推荐");
  assert.equal(relevance.get("sort"), null);
});
