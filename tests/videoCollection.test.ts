import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";
import { createMemoryRouter } from "react-router";

const componentSource = readFileSync(
  new URL("../src/components/MobileVideoCollection.tsx", import.meta.url),
  "utf8"
);
const detailSource = readFileSync(
  new URL("../src/pages/VideoDetailPage.tsx", import.meta.url),
  "utf8"
);
const railSource = readFileSync(
  new URL("../src/components/RecommendedRail.tsx", import.meta.url),
  "utf8"
);
const railSkeletonSource = readFileSync(
  new URL("../src/components/VideoRailSkeleton.tsx", import.meta.url),
  "utf8"
);
const railMobileHeadingSource = readFileSync(
  new URL("../src/components/VideoRailMobileHeading.tsx", import.meta.url),
  "utf8"
);
const collectionHookSource = readFileSync(
  new URL("../src/lib/useLazyVideoCollection.ts", import.meta.url),
  "utf8"
);
const cardPreviewHookSource = readFileSync(
  new URL("../src/lib/useCardPreview.ts", import.meta.url),
  "utf8"
);
const dataSource = readFileSync(
  new URL("../node_modules/@91/client/src/videos.ts", import.meta.url),
  "utf8"
);
const detailStylesSource = readFileSync(new URL("../src/styles/video-detail.css", import.meta.url), "utf8");
const stylesSource = [
  detailStylesSource,
  readFileSync(new URL("../src/styles/video-collection.css", import.meta.url), "utf8"),
].join("\n");

test("video detail renders a directory collection only when it has siblings", () => {
  assert.match(
    detailSource,
    /collectionSummary && \([\s\S]*?<MobileVideoCollection[\s\S]*?videoId=\{detail\.id\}[\s\S]*?collection=\{collectionSummary\}/
  );
  assert.match(componentSource, />合集</);
  assert.match(componentSource, /collection\.currentIndex\}\/\{collection\.total/);
  assert.doesNotMatch(componentSource, /\bListVideo\b/);
  assert.match(
    componentSource,
    /collection\.currentIndex\}\/\{collection\.total[\s\S]*?<ChevronRight/
  );
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-entry__position\s*>\s*svg:first-child/
  );
});

test("collection items load lazily through one shared resource", () => {
  assert.match(
    dataSource,
    /`\/api\/video\/\$\{encodeURIComponent\(id\)\}\/collection\/summary`/
  );
  assert.match(
    detailSource,
    /if \(!id \|\| deletedVideoIDs\.has\(id\) \|\| !detail\?\.collectionCandidate\) \{[\s\S]*?return;[\s\S]*?fetchVideoCollectionSummary\(id, \{ signal: controller\.signal \}\)/
  );
  assert.match(detailSource, /cachedCollectionSummariesByID/);
  assert.match(
    dataSource,
    /`\/api\/video\/\$\{encodeURIComponent\(id\)\}\/collection\$\{previewQuery\}`/
  );
  assert.match(
    componentSource,
    /useLazyVideoCollection\(\s*videoId,\s*open,\s*\{ includePreview: true \}\s*\)/
  );
  assert.match(
    collectionHookSource,
    /if \(!enabled \|\| dataHasRequiredFields\) return/
  );
  assert.match(
    collectionHookSource,
    /fetchVideoCollection\(videoId, \{[\s\S]*?signal:\s*controller\.signal,[\s\S]*?includePreview,/
  );
  assert.match(collectionHookSource, /cachedCollectionsByVideoID/);
  assert.match(
    collectionHookSource,
    /requirePreview && !cached\.includesPreview/
  );
  assert.match(dataSource, /collection\.total !== collection\.items\.length/);
});

test("desktop rail tabs render as filter chips over the shared TabList", () => {
  const styles = postcss.parse(stylesSource);
  const declarations = (selector: string) => {
    const found = new Map<string, string>();
    styles.walkRules((rule) => {
      if (!rule.selectors.includes(selector)) return;
      rule.walkDecls((decl) => { found.set(decl.prop, decl.value); });
    });
    return found;
  };
  const chip = declarations('.vd-rail__tabs [role="tab"]');
  assert.equal(chip.get("border-radius"), "var(--radius-pill)");
  assert.equal(chip.get("background-color"), "var(--bg-hover)");
  const selected = declarations('.vd-rail__tabs [role="tab"][aria-selected="true"]');
  assert.equal(selected.get("background-color"), "var(--accent)");
  assert.equal(selected.get("color"), "var(--text-on-accent)");
  assert.equal(
    declarations('.vd-rail__tabs [role="tab"] > span:last-child').get("display"),
    "none",
    "the underline indicator is hidden"
  );
});

test("desktop recommendation rail always uses tabs while mobile keeps its heading", () => {
  assert.match(
    detailSource,
    /<RecommendedRail[\s\S]*?videos=\{visibleRecommendations\}[\s\S]*?videoId=\{detail\.id\}[\s\S]*?collection=\{collectionSummary \?\? undefined\}[\s\S]*?recommendationsLoading=\{recommendationsLoading\}[\s\S]*?recommendationsError=\{recommendationsError\}/
  );
  assert.match(
    railSource,
    /className="content-tabs vd-rail__tabs"[\s\S]*?role="tablist"[\s\S]*?label="推荐视频"[\s\S]*?label="相关合集"/
  );
  assert.doesNotMatch(
    railSource,
    /\{hasCollection && \(\s*<div[\s\S]*?className="content-tabs vd-rail__tabs"/
  );
  assert.match(
    railSource,
    /desktop && hasCollection && activeView === "collection"/
  );
  assert.match(
    railSource,
    /<TabList[\s\S]*?value=\{activeView\}[\s\S]*?onChange=\{\(next\) => selectView\(next as RailView\)\}/
  );
  assert.match(
    railSource,
    /value="collection"[\s\S]*?aria-disabled=\{!hasCollection \|\| undefined\}/
  );
  assert.doesNotMatch(railSource, /content-tabs__tab|vd-rail__tab\b/);
  assert.doesNotMatch(railSkeletonSource, /content-tabs__tab|vd-rail__tab\b/);
  assert.doesNotMatch(stylesSource, /\.vd-rail__tab\[aria-selected="true"\]/);
  assert.doesNotMatch(stylesSource, /\.vd-(?:rail|collection-sheet)__state\s+button\b/);
  assert.match(
    railMobileHeadingSource,
    /<header className="vd-rail__head vd-rail__head--mobile-only">/
  );
  assert.match(
    railMobileHeadingSource,
    /<svg[\s\S]*?className="vd-rail__head-icon"[\s\S]*?viewBox="0 0 640 640"[\s\S]*?aria-hidden="true"/
  );
  assert.doesNotMatch(railMobileHeadingSource, /ListCollapse/);
  assert.match(railSource, /<VideoRailMobileHeading \/>/);
  assert.match(railSkeletonSource, /<VideoRailMobileHeading \/>/);
  assert.match(
    stylesSource,
    /\.vd-rail__head-icon\s*\{[^}]*flex:\s*0 0 20px;[^}]*width:\s*20px;[^}]*height:\s*20px;[^}]*color:\s*var\(--text-default\);/s
  );
  assert.doesNotMatch(stylesSource, /\.vd-rail__head-icon span/);
  assert.match(
    stylesSource,
    /\.vd-rail__head\.vd-rail__head--mobile-only\s*\{\s*display:\s*none;/
  );
  const styles = postcss.parse(stylesSource);
  for (const [selector, display] of [
    [".vd-rail--collection-only", "none"],
    [".vd-rail__tabs", "none"],
    [".vd-rail__tabpanel--collection", "none"],
    [".vd-rail__head.vd-rail__head--mobile-only", "flex"],
  ]) {
    const queries: string[] = [];
    styles.walkRules((rule) => {
      if (!rule.selectors.includes(selector)) return;
      if (!rule.nodes.some((node) =>
        node.type === "decl" && node.prop === "display" && node.value === display
      )) return;
      const media = rule.parent;
      assert.ok(media?.type === "atrule" && media.name === "media");
      queries.push(media.params);
    });
    assert.deepEqual(queries, ["(max-width: 768px)"], selector);
  }
});

test("recommendation loading and failures stay inside the independent rail", () => {
  assert.match(
    railSource,
    /recommendationsLoading && !hasRecommendations \? \([\s\S]*?<VideoRailRowsSkeleton label="正在加载推荐视频" \/>/
  );
  assert.match(
    railSource,
    /recommendationsError && !hasRecommendations \? \([\s\S]*?role="alert"[\s\S]*?onClick=\{onRetryRecommendations\}/
  );
  assert.match(
    detailSource,
    /onRetryRecommendations=\{\(\) =>\s*setRecommendationsLoadVersion\(\(version\) => version \+ 1\)/
  );
  assert.doesNotMatch(
    detailSource,
    /Promise\.all\(\[[^\]]*detailRequest[^\]]*recommendationsRequest/
  );
});

test("desktop tab switches preserve both list instances", () => {
  assert.match(
    railSource,
    /className="vd-rail__tabpanel vd-rail__tabpanel--recommended"[\s\S]*?hidden=\{showCollection\}/
  );
  assert.match(
    railSource,
    /className="vd-rail__tabpanel vd-rail__tabpanel--collection"[\s\S]*?hidden=\{!showCollection\}/
  );
  assert.match(railSource, /const recommendedItems = useMemo\(/);
  assert.match(railSource, /const collectionItems = useMemo\(/);
  assert.match(
    railSource,
    /const RecommendedItem = memo\(\s*forwardRef<HTMLLIElement, RailItemProps>/
  );
  assert.doesNotMatch(railSource, /\{showCollection \? \(/);
  assert.match(
    railSource,
    /active=\{!showCollection\}/
  );
  assert.match(railSource, /active=\{showCollection && desktop\}/);
  assert.match(
    railSource,
    /collectionViewActive \|\|[\s\S]*?collectionLoadStartedFor === videoId/
  );
  assert.match(
    railSource,
    /nextView === "collection"[\s\S]*?setCollectionLoadStartedFor\(videoId\)/
  );
});

test("desktop collection creates thumbnail resources only near the viewport", () => {
  assert.match(
    railSource,
    /const \[thumbnailActivated, setThumbnailActivated\] = useState\([\s\S]*?variant !== "collection"[\s\S]*?if \(nearView\) setThumbnailActivated\(true\)/
  );
  assert.match(
    railSource,
    /<VideoThumbnail[\s\S]*?src=\{video\.thumbnail\}[\s\S]*?enabled=\{thumbnailActivated\}/
  );
  assert.match(
    cardPreviewHookSource,
    /if \(!previewEnabled \|\| !active \|\| !inView\) stopPreview\(\)/
  );
  assert.match(railSource, /import \{ useCardPreview \}/);
  assert.doesNotMatch(railSource, /function useActivePreviewId/);
  assert.doesNotMatch(railSource, /media\.addEventListener\("change", update\)/);
});

test("desktop and mobile collections request previews and share preview behavior", () => {
  assert.match(dataSource, /options\.includePreview \? "\?preview=1" : ""/);
  assert.match(
    railSource,
    /useLazyVideoCollection\([\s\S]*?\{ includePreview: true \}/
  );
  assert.match(
    railSource,
    /variant="collection"[\s\S]*?shouldRenderPreview && video\.previewSrc[\s\S]*?<PreviewVideo/
  );
  assert.match(railSource, /useCardPreview\(\{ id: video\.id, src: video\.previewSrc, inView, active \}\)/);
  assert.match(
    componentSource,
    /useLazyVideoCollection\(\s*videoId,\s*open,\s*\{ includePreview: true \}\s*\)/
  );
  assert.match(
    componentSource,
    /function CollectionItem\([\s\S]*?video\.previewSrc[\s\S]*?<PreviewVideo/
  );
  assert.match(
    componentSource,
    /className="vd-collection-item__thumb"[\s\S]*?onPointerEnter=\{handlePointerEnter\}[\s\S]*?onTouchStart=\{startPreview\}/
  );
  assert.match(
    componentSource,
    /onClick=\{\(event\) => \{\s*stopPreview\(\);\s*onSelect\(event\)/
  );
  assert.match(componentSource, /import \{ useCardPreview \}/);
  for (const source of [componentSource, railSource]) {
    assert.doesNotMatch(source, /setActiveId|getActiveId|shouldInterceptPreviewTap|TOUCH_PREVIEW_DELAY_MS/);
    assert.match(source, /onPlay=\{handlePreviewPlay\}[\s\S]*?onEnded=\{stopPreview\}/);
    assert.match(source, /<PreviewLoader onFinish=\{finishPreviewLoader\}/);
  }
});

test("recommendation labels stay above the preview", () => {
  assert.match(
    stylesSource,
    /\.vd-rail__duration,\s*\.vd-rail__current\s*\{\s*z-index:\s*2;/
  );
});

test("desktop collection loading state renders six skeleton cards", () => {
  assert.match(railSource, /<VideoRailRowsSkeleton \/>/);
  assert.match(
    railSkeletonSource,
    /className="vd-rail__collection-loading"[\s\S]*?Array\.from\(\{ length: 6 \}\)[\s\S]*?className="vd-rail__loading-row"/
  );
  assert.doesNotMatch(railSkeletonSource, />\s*正在加载相关合集…\s*</);
  assert.match(
    stylesSource,
    /\.vd-rail__loading-row\s*\{[\s\S]*?grid-template-columns:\s*148px minmax\(0, 1fr\);/
  );
  assert.match(railSkeletonSource, /className="vd-skeleton__bone vd-rail__loading-thumb"/);
  assert.match(stylesSource, /\.vd-skeleton__bone\s*\{[^}]*animation:\s*shimmer\s/);
});

test("recommendation loading cards use two top-aligned text bars", () => {
  // A title bar and a meta bar sit on the lines a loaded row's text occupies.
  assert.match(
    railSkeletonSource,
    /className="vd-rail__loading-body">\s*<span className="vd-skeleton__bone vd-rail__loading-title" \/>\s*<span className="vd-skeleton__bone vd-rail__loading-meta" \/>\s*<\/span>/
  );
  assert.match(stylesSource, /\.vd-rail__loading-row\s*\{[^}]*align-items:\s*start;/s);
  // Like a listing card in miniature: a full-width title bar and a shorter
  // meta bar, the same on every row.
  assert.match(stylesSource, /\.vd-rail__loading-title\s*\{[^}]*width:\s*100%;[^}]*height:\s*14px;[^}]*margin-top:\s*3px;/s);
  assert.match(stylesSource, /\.vd-rail__loading-meta\s*\{[^}]*height:\s*11px;[^}]*margin-top:\s*10px;/s);
  assert.doesNotMatch(stylesSource, /\.vd-rail__loading-row:nth-child/);
});

test("mobile collection loading cards match the two-bar skeleton", () => {
  assert.match(
    componentSource,
    /className="vd-collection-sheet__skeleton-body">\s*<span \/>\s*<span \/>\s*<\/span>/
  );
  assert.doesNotMatch(
    componentSource,
    /className="vd-collection-sheet__skeleton-body">\s*(?:<span \/>\s*){3}/
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__skeleton-row\s*\{[^}]*align-items:\s*start;/s
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__skeleton-body span\s*\{[^}]*width:\s*100%;[^}]*height:\s*13px;/s
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__skeleton-body span:nth-child\(2\)\s*\{[^}]*width:\s*75%;/s
  );
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-sheet__skeleton-body span:nth-child\(3\)/
  );
});

test("mobile collection titles align with the top of their thumbnails", () => {
  assert.match(
    stylesSource,
    /\.vd-collection-item__link\s*\{[^}]*align-items:\s*start;/s
  );
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-item__body\s*\{[^}]*align-self:\s*stretch;/s
  );
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-item__body\s*\{[^}]*justify-content:\s*center;/s
  );
});

test("desktop collection stays bounded and positions the current video", () => {
  assert.match(
    stylesSource,
    /\.vd-rail__collection-list,\s*\.vd-rail__collection-loading\s*\{[\s\S]*?max-height:\s*calc\(var\(--vd-rail-collection-row-height\) \* 6\);/
  );
  assert.match(
    stylesSource,
    /\.vd-rail__collection-list\s*\{[\s\S]*?overflow-y:\s*auto;[\s\S]*?scrollbar-width:\s*none;/
  );
  assert.match(
    stylesSource,
    /\.vd-rail__collection-list::\-webkit-scrollbar\s*\{[\s\S]*?display:\s*none;/
  );
  // content-visibility clips each row's paint, so the list (not the row)
  // bleeds past the column to keep hover backgrounds rounded and padded.
  assert.match(
    stylesSource,
    /\.vd-rail__collection-list\s*\{[^}]*margin-inline:\s*calc\(var\(--vd-rail-row-bleed\) \* -1\);/
  );
  assert.match(
    stylesSource,
    /\.vd-rail__collection-item \.vd-rail__link\s*\{\s*margin-inline:\s*0;/
  );
  assert.match(
    stylesSource,
    /\.vd-rail__collection-item\s*\{[\s\S]*?content-visibility:\s*auto;[\s\S]*?contain-intrinsic-block-size:\s*var\(--vd-rail-collection-row-height\);/
  );
  assert.match(
    stylesSource,
    /\.vd-rail\s*\{[\s\S]*?--vd-rail-collection-row-height:\s*99\.25px;/
  );
  assert.match(
    stylesSource,
    /@media \(max-width:\s*1024px\)[\s\S]*?\.vd-rail\s*\{[\s\S]*?--vd-rail-collection-row-height:\s*128\.5px;/
  );
  assert.match(
    railSource,
    /function alignCollectionItem\([\s\S]*?current\.getBoundingClientRect\(\)[\s\S]*?list\.scrollHeight - list\.clientHeight[\s\S]*?list\.scrollTop = nextScrollTop/
  );
  assert.match(
    railSource,
    /COLLECTION_POSITION_MAX_FRAMES\s*=\s*8[\s\S]*?COLLECTION_POSITION_STABLE_FRAMES\s*=\s*2/
  );
  assert.match(
    railSource,
    /stableFrames =\s*list && current && alignCollectionItem\(list, current\)[\s\S]*?stableFrames < COLLECTION_POSITION_STABLE_FRAMES[\s\S]*?requestAnimationFrame\(positionCurrentItem\)/
  );
  assert.match(
    railSource,
    /return \(\) => window\.cancelAnimationFrame\(frame\)/
  );
  assert.doesNotMatch(
    railSource,
    /collectionScrollPositionRef|handleCollectionScroll/
  );
  assert.match(railSource, /aria-current=\{current \? "page" : undefined\}/);
  // The "当前视频" badge alone marks the current video; the row stays unstyled.
  assert.match(railSource, /\{current && \(\s*<span className="vd-rail__current">当前视频<\/span>/);
  assert.doesNotMatch(stylesSource, /\.vd-rail__link\[aria-current="page"\]/);
});

test("mobile collection uses an accessible scroll-locked bottom sheet", () => {
  assert.match(componentSource, /createPortal\(/);
  assert.match(componentSource, /role="dialog"/);
  assert.match(componentSource, /aria-modal="true"/);
  assert.match(componentSource, /useDocumentScrollLock\(open\)/);
  assert.match(componentSource, /event\.key !== "Escape"/);
  assert.match(componentSource, /currentItemRef/);
  assert.match(componentSource, /setAscending\(\(value\) => !value\)/);
  assert.match(componentSource, /aria-current=\{current \? "page" : undefined\}/);
});

test("mobile collection uses native close requests with a history fallback", () => {
  assert.match(componentSource, /useNavigate\(\)/);
  assert.match(
    componentSource,
    /const historyOpen = collectionSheetVideoId\(locationState\) === videoId/
  );
  assert.match(
    componentSource,
    /const open = historyOpen \|\| nativeOpenKey === location\.key/
  );
  assert.match(
    componentSource,
    /if \(supportsNativeBack\(\)\) \{\s*setNativeOpenKey\(location\.key\);\s*return;/
  );
  assert.match(
    componentSource,
    /useNativeBackHandler\(open, \(\) => closeSheet\(true, false\)\)/
  );
  assert.match(
    componentSource,
    /navigate\(routeToPath\(location\), \{[\s\S]*?\[COLLECTION_SHEET_HISTORY_STATE_KEY\]: \{ videoId \}/
  );
  assert.match(
    componentSource,
    /function closeSheet\([\s\S]*?if \(historyOpen\) navigate\(-1\);\s*else setNativeOpenKey\(null\)/
  );
  assert.match(
    componentSource,
    /const detailNavigationState = useMemo\([\s\S]*?continueVideoDetailNavigationState\(returnPath, location\.state\)/
  );
  assert.match(
    componentSource,
    /replaceHistory=\{historyOpen\}/
  );
  assert.match(
    componentSource,
    /<Link\s+to=\{video\.href\}\s+replace=\{replaceHistory\}\s+state=\{navigationState\}/
  );
});

test("history fallback closes the collection layer before leaving the video", async () => {
  const router = createMemoryRouter([{ path: "*", element: null }], {
    initialEntries: [
      "/list",
      { pathname: "/video/current", state: { from: "/list" } },
    ],
    initialIndex: 1,
  });

  try {
    await router.navigate("/video/current", {
      state: {
        from: "/list",
        mobileVideoCollection: { videoId: "current" },
      },
    });
    await router.navigate(-1);

    assert.equal(router.state.location.pathname, "/video/current");
    assert.deepEqual(router.state.location.state, { from: "/list" });

    await router.navigate(-1);
    assert.equal(router.state.location.pathname, "/list");
  } finally {
    router.dispose();
  }
});

test("selecting another collection item replaces the fallback history layer", async () => {
  const router = createMemoryRouter([{ path: "*", element: null }], {
    initialEntries: [
      "/list",
      { pathname: "/video/current", state: { from: "/list" } },
    ],
    initialIndex: 1,
  });

  try {
    await router.navigate("/video/current", {
      state: {
        from: "/list",
        mobileVideoCollection: { videoId: "current" },
      },
    });
    await router.navigate("/video/next", {
      replace: true,
      state: { from: "/list" },
    });
    await router.navigate(-1);

    assert.equal(router.state.location.pathname, "/video/current");
    assert.deepEqual(router.state.location.state, { from: "/list" });
  } finally {
    router.dispose();
  }
});

test("collection view counts match recommendation rail meta format without an eye icon", () => {
  assert.match(
    componentSource,
    /className="vd-collection-item__meta">\s*<span>\{formatCount\(video\.views\)\} 观看<\/span>\s*\{video\.publishedAt && <span>\{video\.publishedAt\}<\/span>\}/
  );
  assert.match(
    stylesSource,
    /\.vd-collection-item__meta\s*\{[^}]*gap:\s*0 6px;[\s\S]*?\.vd-collection-item__meta span \+ span::before\s*\{[^}]*content:\s*"·";/
  );
  assert.doesNotMatch(componentSource, /<Eye\b|<Play\b|次观看/);
  assert.doesNotMatch(railSource, /<Eye\b|vd-rail__views/);
});

test("collection sheet uses a compact header without shrinking the close hit target", () => {
  assert.match(componentSource, /<IconButton[\s\S]*?className="vd-collection-sheet__close"[\s\S]*?icon=\{<X size=\{18\} strokeWidth=\{2\} aria-hidden="true" \/>\}/);
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__head\s*\{[\s\S]*?min-height:\s*56px;/
  );
  // The button is the visible circle; Astryx grows its touch band to 44px.
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__close\s*\{[^}]*width:\s*34px;[^}]*height:\s*34px;[^}]*border-radius:\s*50%;/
  );
  // Astryx paints the touch press on the button's own `::before`.
  assert.doesNotMatch(stylesSource, /\.vd-collection-sheet__close[^{,]*::before/);
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-sheet__close\s*\{[^}]*background:/
  );
});

test("current collection item uses only a concise thumbnail badge", () => {
  assert.match(componentSource, />\s*当前视频\s*</);
  const currentBadge = componentSource.match(
    /className="vd-collection-item__current-thumb"([\s\S]*?)<\/span>/
  )?.[1];
  assert.ok(currentBadge);
  assert.doesNotMatch(currentBadge, /<Play/);
  assert.match(
    stylesSource,
    /\.vd-collection-item__current-thumb\s*\{[\s\S]*?border-radius:\s*0;[\s\S]*?background:\s*rgba\(8, 8, 10, 0\.72\);[\s\S]*?color:\s*#fff;/
  );
  assert.doesNotMatch(componentSource, /正在播放|vd-collection-item__playing|is-current/);
  assert.doesNotMatch(
    stylesSource,
    /\.vd-collection-item\.is-current|\.vd-collection-item__playing/
  );
  assert.doesNotMatch(stylesSource, /\.vd-collection-item__link\[aria-current="page"\]/);
});

test("collection sheet follows a downward drag and dismisses past a threshold", () => {
  assert.match(componentSource, /onPointerDown=\{beginSheetDrag\}/);
  assert.match(componentSource, /setPointerCapture\(pointerId\)/);
  assert.match(componentSource, /offset >= distanceThreshold/);
  assert.doesNotMatch(componentSource, /velocityY|SHEET_DISMISS_(?:FLICK|VELOCITY)/);
  assert.match(componentSource, /SHEET_DISMISS_HEIGHT_RATIO\s*=\s*0\.25/);
  assert.match(
    componentSource,
    /sheetHeight \* SHEET_DISMISS_HEIGHT_RATIO/
  );
  assert.match(componentSource, /finishSheetDrag\(event, true\)/);
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__drag-zone\s*\{[\s\S]*?touch-action:\s*none;/
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet\.is-dragging\s*\{[\s\S]*?transition:\s*none;/
  );
});

test("collection toolbar is part of the drag surface without stealing controls", () => {
  assert.match(
    componentSource,
    /<header className="vd-collection-sheet__head">[\s\S]*?<\/header>\s*<div className="vd-collection-sheet__toolbar">[\s\S]*?<\/div>\s*<\/div>\s*\{loading && !data/
  );
  assert.match(
    componentSource,
    /if \(target\.closest\("button, a, input, select, textarea"\)\) return/
  );
});

test("an incomplete pull snaps back without replaying the entrance animation", () => {
  const sheetBlock = stylesSource.match(
    /\.vd-collection-sheet\s*\{([\s\S]*?)\}/
  )?.[1];
  assert.ok(sheetBlock);
  assert.doesNotMatch(sheetBlock, /animation\s*:/);
  assert.match(
    stylesSource,
    /\.vd-collection-sheet\.is-entering\s*\{[\s\S]*?animation:\s*vd-collection-sheet-in/
  );
  assert.match(
    componentSource,
    /className="vd-collection-sheet is-entering"[\s\S]*?classList\.remove\("is-entering"\)/
  );
  assert.match(
    componentSource,
    /classList\.remove\("is-entering", "is-dismissing"\)/
  );
});

test("pulling an already top-aligned collection list hands off to the sheet", () => {
  assert.match(componentSource, /list\.scrollTop > 1/);
  assert.match(
    componentSource,
    /deltaY <= 0 \|\| Math\.abs\(deltaX\) > Math\.abs\(deltaY\)/
  );
  assert.match(
    componentSource,
    /addEventListener\("touchmove", handleTouchMove, \{ passive: false \}\)/
  );
  assert.match(
    componentSource,
    /event\.preventDefault\(\);[\s\S]*?beginSheetDragAt\([\s\S]*?pull\.touchId/
  );
  assert.match(componentSource, /finishSheetDragAt\([\s\S]*?cancelled/);
});

test("the mobile collection row fills the band down to the recommendations hairline", () => {
  assert.match(
    stylesSource,
    /\.vd-mobile-collection\s*\{[^}]*margin-bottom:\s*calc\(var\(--vd-section-gap, 0px\) \* -1\);/
  );
});

test("detail, tags, and collection sections use a compact mobile stack", () => {
  assert.match(
    detailSource,
    /className="vd-detail-panels"[\s\S]*?className="vd-summary"[\s\S]*?<VideoInfoPanel[\s\S]*?<MobileVideoCollection/
  );
  assert.match(
    stylesSource,
    /@media \(max-width:\s*768px\)[\s\S]*?\.vd-detail-panels\s*\{\s*gap:\s*10px;/
  );
});

test("mobile recommendations open with the tags hairline and no stacked spacing", () => {
  const mobileStyles = detailStylesSource.slice(
    detailStylesSource.lastIndexOf("@media (max-width: 768px)")
  );
  assert.match(
    mobileStyles,
    /\.vd-layout\s*\{[^}]*--vd-section-gap:\s*var\(--space-4\);[^}]*gap:\s*var\(--vd-section-gap\);/
  );

  // Same divider as `.vd-info`: the layout gap sits above the hairline and the
  // heading's padding below it, so neither side stacks a second spacing.
  const railRules = Array.from(mobileStyles.matchAll(/\.vd-rail\s*\{([^}]*)\}/g));
  assert.ok(railRules.length > 0);
  for (const [, rule] of railRules) {
    assert.match(rule, /border-top:\s*1px solid var\(--border-subtle\);/);
    assert.match(rule, /padding-top:\s*0;/);
  }
  assert.match(detailStylesSource, /\.vd-info\s*\{[^}]*border-top:\s*1px solid var\(--border-subtle\);/s);

  assert.match(
    mobileStyles,
    /\.vd-rail__head\s*\{\s*padding:\s*var\(--space-3\) 0;/
  );
  assert.doesNotMatch(detailStylesSource, /\.vd-rail__head\s*\{[^}]*border-bottom/s);
});

test("mobile collection trigger stays hidden on desktop and becomes a bottom sheet on mobile", () => {
  assert.match(
    stylesSource,
    /\.vd-mobile-collection,\s*\.vd-collection-sheet-modal\s*\{\s*display:\s*none;/s
  );
  assert.match(
    stylesSource,
    /@media \(max-width:\s*768px\)\s*\{[\s\S]*?\.vd-mobile-collection\s*\{\s*display:\s*block;/s
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet-modal\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?align-items:\s*flex-end;/s
  );
  assert.match(stylesSource, /env\(safe-area-inset-bottom, 0px\)/);
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__list,[\s\S]*?scrollbar-width:\s*none;/
  );
  assert.match(
    stylesSource,
    /\.vd-collection-sheet__list::\-webkit-scrollbar,[\s\S]*?display:\s*none;/
  );
});
