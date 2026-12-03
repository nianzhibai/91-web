import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const actionsSource = readFileSync(
  new URL("../src/components/VideoActions.tsx", import.meta.url),
  "utf8"
);
const detailCss = [
  readFileSync(new URL("../src/styles/video-detail.css", import.meta.url), "utf8"),
  readFileSync(new URL("../src/styles/video-detail-dialogs.css", import.meta.url), "utf8"),
].join("\n");
const detailPageSource = readFileSync(
  new URL("../src/pages/VideoDetailPage.tsx", import.meta.url),
  "utf8"
);
const infoPanelSource = readFileSync(
  new URL("../src/components/VideoInfoPanel.tsx", import.meta.url),
  "utf8"
);

test("detail reactions hydrate account state and submit mutually exclusive updates without visitId", () => {
  assert.match(actionsSource, /normalizeVideoReaction\(video\.reaction\)/);
  assert.match(actionsSource, /nextVideoReaction\(previousReaction, selected\)/);
  assert.match(actionsSource, /setVideoReaction\(video\.id, nextReaction\)/);
  assert.doesNotMatch(actionsSource, /visitId|createVideoReactionVisitId/);
  assert.match(actionsSource, /onPressedChange=\{\(\) => void handleReaction\("like"\)\}/);
  assert.match(actionsSource, /onPressedChange=\{\(\) => void handleReaction\("dislike"\)\}/);
  assert.match(actionsSource, /isDisabled=\{reactionPending\}/);
  assert.doesNotMatch(actionsSource, /\/api\/video\/.*\/like/);
});

test("detail like and dislike buttons share one segmented pill on wider screens", () => {
  assert.doesNotMatch(actionsSource, /vd-actions__divider/);
  assert.match(
    detailCss,
    /\.vd-actions__group\s*\{[^}]*gap:\s*var\(--space-2\)/s
  );
  assert.match(
    detailCss,
    /\.vd-actions__pill\s*\{[^}]*border:\s*1px solid transparent[^}]*border-radius:\s*var\(--radius-pill\)/s
  );
  assert.match(
    detailCss,
    /@media \(min-width:\s*481px\)\s*\{\s*\.vd-actions__group\s*\{[^}]*gap:\s*0;[^}]*border-radius:\s*var\(--radius-pill\)/s
  );
  assert.match(
    detailCss,
    /\.vd-actions__group > \.vd-actions__pill:last-child::before\s*\{[^}]*width:\s*1px;[^}]*background:\s*var\(--border-strong\)/s
  );
});

test("reaction hover feedback excludes touch devices and selected buttons", () => {
  assert.match(
    detailCss,
    /@media \(hover:\s*hover\) and \(pointer:\s*fine\)\s*\{\s*\.vd-actions__pill:hover:not\(\.is-active\)\s*\{[^}]*color:\s*var\(--text-strong\)/s
  );
  assert.doesNotMatch(
    detailCss,
    /\.vd-actions__pill:hover(?:\s*\{|:not\(:disabled\))/
  );
  assert.match(
    detailCss,
    /\.vd-actions__pill\.is-active\s*\{[^}]*background:\s*var\(--accent\)[^}]*color:\s*var\(--text-on-accent\)/s
  );
  // Astryx ToggleButton wraps its icon inside spans; direct-child `> svg` misses it.
  assert.match(detailCss, /\.vd-actions__pill\s+svg\s*\{[^}]*fill-opacity:\s*0;/s);
  assert.match(detailCss, /\.vd-actions__pill\.is-active\s+svg\s*\{[^}]*fill-opacity:\s*1;/s);
  assert.doesNotMatch(detailCss, /\.vd-actions__pill[^\n{]*>\s*svg/);
});

test("share and reaction buttons share the same pill surface", () => {
  assert.match(
    detailCss,
    /\.vd-actions__pill\s*\{[^}]*background:\s*var\(--bg-hover\)/s
  );
  assert.match(
    detailCss,
    /\.vd-actions__btn\s*\{[^}]*border-radius:\s*var\(--radius-pill\);[^}]*background:\s*var\(--bg-hover\)/s
  );
  assert.doesNotMatch(detailCss, /\.vd-actions__share:not\(\.is-success\)/);
});

test("share success feedback remains independent of hover", () => {
  assert.match(
    detailCss,
    /\.vd-actions__share\.is-success\s*\{[^}]*background:\s*var\(--success-soft\)[^}]*color:\s*var\(--success\)/s
  );
});

test("detail playback actions only expose delete as the management action", () => {
  assert.doesNotMatch(actionsSource, /不再显示/);
  assert.doesNotMatch(actionsSource, /EyeOff/);
  assert.doesNotMatch(actionsSource, /onHideVideo/);
  assert.doesNotMatch(actionsSource, /hideSaving/);
  assert.doesNotMatch(actionsSource, /vd-actions__hide/);
  assert.match(actionsSource, /label="删除这个视频"/);
  assert.doesNotMatch(detailPageSource, /hideVideo/);
  assert.doesNotMatch(detailPageSource, /handleHideVideo/);
  assert.doesNotMatch(detailPageSource, /onHideVideo/);
});

test("detail recommendations stay stable when returning from another video", () => {
  assert.match(
    detailPageSource,
    /const cachedRecommendationsByID = new Map<string, VideoItem\[\]>\(\)/
  );
  assert.match(
    detailPageSource,
    /function readCachedRecommendations\(id: string\): VideoItem\[\] \| null/
  );
  assert.match(
    detailPageSource,
    /function rememberRecommendations\(id: string, videos: VideoItem\[\]\)[\s\S]*?if \(cachedRecommendationsByID\.has\(id\)\) return;/
  );
  assert.match(
    detailPageSource,
    /const \[initialRecommendations\] = useState<VideoItem\[\] \| null>\([\s\S]*?readCachedRecommendations\(id\)/
  );
  assert.match(
    detailPageSource,
    /rememberRecommendations\(id, videos\);\s*setRecommendations\(cachedRecommendationsByID\.get\(id\) \?\? videos\)/
  );
});

test("detail background refresh preserves confirmed local reaction snapshot", () => {
  assert.match(
    detailPageSource,
    /const reactionSnapshotRef = useRef<[\s\S]*VideoReactionResult/
  );
  assert.match(
    detailPageSource,
    /localReaction\?\.videoId === stableDetail\.id/
  );
  assert.match(
    detailPageSource,
    /reaction:\s*localReaction\.reaction,[\s\S]*likes:\s*localReaction\.likes,[\s\S]*dislikes:\s*localReaction\.dislikes/
  );
  assert.match(
    detailPageSource,
    /reactionSnapshotRef\.current = \{ videoId: id, \.\.\.result \}/
  );
  assert.match(
    detailPageSource,
    /cachedRecommendationsByID\.delete\(videoID\)/
  );
  assert.match(
    detailPageSource,
    /subscribeSessionCleanup\(\(\) => \{[\s\S]*cachedVideoDetailsByID\.clear\(\);/
  );
});

test("detail history navigation renders cached content before background refresh", () => {
  assert.match(detailPageSource, /const DETAIL_CACHE_LIMIT = 20;/);
  assert.match(
    detailPageSource,
    /const cachedVideoDetailsByID = new Map<string, VideoDetailSnapshot>\(\)/
  );
  assert.match(
    detailPageSource,
    /<VideoDetailContent key=\{id \?\? "missing"\} id=\{id\} \/>/
  );
  assert.match(
    detailPageSource,
    /const \[initialSnapshot\] = useState<VideoDetailSnapshot \| null>\(\(\) =>\s*id \? readCachedVideoDetail\(id\) : null/
  );
  assert.match(
    detailPageSource,
    /const \[loading, setLoading\] = useState\(initialSnapshot === null\)/
  );
  assert.match(
    detailPageSource,
    /const detailRequest = prefetchedDetail \?\? fetchVideoDetail\(id\);[\s\S]*?detailRequest[\s\S]*?\.then\(\(d\) =>[\s\S]*?setLoading\(false\)/
  );
  assert.doesNotMatch(
    detailPageSource,
    /Promise\.all\(\[detailRequest, fetchTags\(\)\]\)/
  );
  assert.match(
    detailPageSource,
    /\.catch\(\(\) => \{[\s\S]*?setDetailError\("视频信息暂时无法加载，请稍后重试"\);[\s\S]*?setLoading\(false\)/
  );
  assert.match(
    detailPageSource,
    /const \[entryNavigationType\] = useState\(navigationType\)[\s\S]*?if \(entryNavigationType !== "POP"\)/
  );
  assert.match(detailPageSource, /if \(!initialSnapshot\) setLoading\(true\)/);
});

test("detail page defers subtitles to the player menu", () => {
  assert.doesNotMatch(detailPageSource, /haveSameSubtitles/);
  assert.doesNotMatch(detailPageSource, /subtitles:\s*stableSubtitles/);
  assert.match(detailPageSource, /const loadSubtitles = useCallback/);
  assert.match(detailPageSource, /loadSubtitles=\{loadSubtitles\}/);
});

test("detail dialogs use Astryx layout slots so title, copy and actions share one inset", () => {
  // DialogHeader is a LayoutHeader: stacking it beside raw content in a padded
  // Dialog indents the title twice. Layout slots read one padding token.
  for (const source of [detailPageSource, infoPanelSource]) {
    assert.match(source, /import \{ Layout, LayoutContent, LayoutFooter \} from "@astryxdesign\/core\/Layout";/);
    assert.match(source, /className="vd-dialog"/);
    assert.match(source, /<Layout\s+header=\{\s*<DialogHeader[\s\S]*?hasDivider=\{false\}[\s\S]*?content=\{\s*<LayoutContent>[\s\S]*?footer=\{\s*<LayoutFooter>/);
  }
  assert.match(detailCss, /\.vd-dialog\s*\{[^}]*--astryx-dialog-padding:\s*var\(--space-6\);[^}]*--astryx-dialog-padding-block-start:\s*var\(--space-5\);/s);
  assert.match(
    detailCss,
    /@media \(max-width:\s*768px\)\s*\{\s*\.vd-dialog\s*\{[^}]*--astryx-dialog-padding:\s*var\(--space-4\);/s
  );
  // The hand-built modal these dialogs replaced is gone, styles included.
  assert.doesNotMatch(detailCss, /\.vd-delete-(?:modal|dialog|head|title|action|confirm|error)\b/);
});

test("detail delete source option leaves checkbox layout to Astryx", () => {
  // Legacy grid/descendant rules for the native checkbox squeezed the Astryx
  // CheckboxInput label into a one-character column.
  assert.doesNotMatch(detailCss, /\.vd-delete-option\b/);
});

test("detail tag editor opens as a page modal", () => {
  assert.match(infoPanelSource, /from "@astryxdesign\/core\/Dialog"/);
  assert.match(infoPanelSource, /<Dialog[\s\S]*?isOpen=\{editingTags\}/);
  assert.match(infoPanelSource, /<DialogHeader[\s\S]*?title="选择适用的标签"/);
});

test("detail tag editor chips hide counts and avoid divider lines", () => {
  assert.doesNotMatch(infoPanelSource, /typeof tag\.count/);
  assert.doesNotMatch(infoPanelSource, /<em>\{tag\.count\}<\/em>/);
  assert.doesNotMatch(detailCss, /vd-tag-editor__chip em/);
  // Header and footer carry no dividers; the grid adds no inset of its own.
  assert.match(infoPanelSource, /title="选择适用的标签"[\s\S]*?hasDivider=\{false\}/);
  assert.doesNotMatch(infoPanelSource, /<LayoutFooter hasDivider/);
  assert.doesNotMatch(detailCss, /\.vd-tag-editor(?:-modal|__head|__chip|__btn|__actions|__close)?\s*\{/);
  assert.match(detailCss, /\.vd-tag-editor__grid\s*\{(?![^}]*padding)[^}]*\}/s);
});

test("detail tag labels omit the hash prefix", () => {
  assert.match(infoPanelSource, /<Badge key=\{t\} variant="neutral" label=\{t\} \/>/);
  assert.doesNotMatch(infoPanelSource, /#\{t\}/);
});
