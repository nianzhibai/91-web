import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DRIVE_KIND_META,
  DRIVE_KIND_ORDER,
  driveKindAbbr,
  sourceKindFromLabel,
} from "../src/lib/driveKinds.ts";
import { getDriveShortName } from "../src/shorts/shortsFormat.ts";

const tokensCss = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const videoCardCss = readFileSync(new URL("../src/styles/video-card.css", import.meta.url), "utf8");
const videoDetailCss = readFileSync(new URL("../src/styles/video-detail.css", import.meta.url), "utf8");
const adminCss = readFileSync(new URL("../src/styles/admin.css", import.meta.url), "utf8");

test("sourceKindFromLabel and getDriveShortName recognize every canonical drive kind", () => {
  for (const kind of DRIVE_KIND_ORDER) {
    const meta = DRIVE_KIND_META[kind];
    assert.equal(sourceKindFromLabel(kind), kind, `kind "${kind}" should match itself`);
    assert.equal(sourceKindFromLabel(meta.label), kind, `label "${meta.label}" should match "${kind}"`);
    assert.equal(getDriveShortName(meta.label), meta.shortName);
    assert.equal(driveKindAbbr(kind), meta.abbr);
  }
  assert.equal(sourceKindFromLabel("Google Drive"), "googledrive");
  assert.equal(sourceKindFromLabel("谷歌云盘"), "googledrive");
  assert.equal(getDriveShortName("Google Drive"), "GD");
  assert.equal(getDriveShortName("爬虫来源"), "爬虫");
});

test("drive brand color tokens and badge selectors cover every canonical drive kind", () => {
  for (const kind of DRIVE_KIND_ORDER) {
    assert.match(tokensCss, new RegExp(`--drive-${kind}:`), `tokens.css missing --drive-${kind}`);
    assert.match(
      videoCardCss,
      new RegExp(`\\.source-badge\\[data-kind="${kind}"\\]`),
      `video-card.css missing .source-badge[data-kind="${kind}"]`
    );
    assert.match(
      videoDetailCss,
      new RegExp(`\\.vd-meta__chip\\[data-tone="${kind}"\\]`),
      `video-detail.css missing .vd-meta__chip[data-tone="${kind}"]`
    );
    assert.match(
      adminCss,
      new RegExp(`data-kind="${kind}"`),
      `admin.css missing data-kind="${kind}"`
    );
  }
});
