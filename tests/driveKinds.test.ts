import assert from "node:assert/strict";
import test from "node:test";
import {
  DRIVE_KIND_META,
  DRIVE_KIND_ORDER,
  driveKindAbbr,
  sourceKindFromLabel,
} from "../src/lib/driveKinds.ts";
import { getDriveShortName } from "../src/shorts/shortsFormat.ts";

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
