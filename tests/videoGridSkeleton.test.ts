import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const videoGridSource = readFileSync(
  new URL("../src/components/VideoGrid.tsx", import.meta.url),
  "utf8"
);
const cardSource = readFileSync(new URL("../src/components/VideoCard.tsx", import.meta.url), "utf8");
const videoCardCss = readFileSync(
  new URL("../src/styles/video-card.css", import.meta.url),
  "utf8"
);

function ruleBody(css: string, selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `Expected CSS rule for ${selector}`);
  return match[1];
}

/** A selector's own rule, skipping grouped rules such as `a,\nb { ... }`. */
function standaloneRuleBody(css: string, selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?<!,\\n)^${escapedSelector}\\s*\\{([^}]*)\\}`, "m"));
  assert.ok(match, `Expected a standalone CSS rule for ${selector}`);
  return match[1];
}

test("video skeleton mirrors thumbnail, title, and metadata structure", () => {
  assert.match(videoGridSource, /className="skeleton-card__thumb"/);
  assert.match(videoGridSource, /className="skeleton-card__title"/);
  assert.match(videoGridSource, /className="skeleton-card__meta"/);
  assert.match(videoGridSource, /className="video-grid-loading"/);

  const skeleton = ruleBody(videoCardCss, ".skeleton-card");
  const thumb = ruleBody(videoCardCss, ".skeleton-card__thumb");

  assert.match(skeleton, /--skeleton-shimmer-base\s*:/);
  // Skeleton geometry follows the card: a 16:9 rounded thumbnail on no frame.
  assert.match(thumb, /aspect-ratio\s*:\s*16 \/ 9/);
  assert.match(thumb, /border-radius\s*:\s*var\(--radius-md\)/);
  assert.match(ruleBody(videoCardCss, ".thumb-frame"), /aspect-ratio\s*:\s*16 \/ 9/);
  // Two bars: a full-width title and a shorter metadata line, both with a
  // small radius so they read as bars rather than pills.
  const title = standaloneRuleBody(videoCardCss, ".skeleton-card__title");
  assert.match(title, /width:\s*100%;/);
  assert.match(title, /height:\s*16px;/);
  assert.match(title, /border-radius:\s*4px;/);
  const meta = standaloneRuleBody(videoCardCss, ".skeleton-card__meta");
  assert.match(meta, /height:\s*12px;/);
  assert.match(meta, /border-radius:\s*4px;/);
  assert.equal(videoGridSource.match(/className="skeleton-card__title"/g)?.length, 1);
  assert.equal(videoGridSource.match(/className="skeleton-card__meta"/g)?.length, 1);
  assert.doesNotMatch(videoCardCss, /skeleton-card__title--short|\.skeleton-card:nth-child/);
  // Fades in late so fast loads skip the skeleton.
  assert.match(
    ruleBody(videoCardCss, ".video-grid-loading"),
    /animation:\s*video-grid-loading-in var\(--motion-normal\) var\(--ease-out\) 120ms both;/
  );
  assert.match(skeleton, /background\s*:\s*transparent/);
  assert.match(skeleton, /--skeleton-shimmer-base\s*:\s*var\(--bg-skeleton\)/);
  assert.match(skeleton, /--skeleton-shimmer-highlight\s*:\s*var\(--bg-elevated\)/);
  assert.doesNotMatch(videoCardCss, /is-compact/);
});

test("video card titles show one line so each grid row's metadata lines up", () => {
  const title = standaloneRuleBody(videoCardCss, ".video-title");
  assert.match(title, /overflow:\s*hidden;\s*white-space:\s*nowrap;\s*text-overflow:\s*ellipsis;/);
  assert.doesNotMatch(title, /line-clamp/);
  // The skeleton keeps the card's height: its meta bar sits below one title line.
  assert.match(standaloneRuleBody(videoCardCss, ".skeleton-card__title"), /margin-bottom:\s*calc\(1lh - 16px\);/);
  // The full title stays available as the hover tooltip.
  assert.match(cardSource, /<h3 className="video-title" title=\{video\.title\}>/);
});
