import assert from "node:assert/strict";
import test from "node:test";
import { applyVisualFields, changedVisualFields, configDocument, parseConfig } from "../src/admin/settings/configYaml";
import { YTDLP_DEFAULTS } from "../src/admin/settings/ytdlpYaml";

test("yt-dlp settings round-trip through the shared draft", () => {
  for (const source of ["# keep\npreview: { enabled: true }\n", "{}\n", "ytdlp:\n", "ytdlp: { enabled: false }\n"]) {
    const before = parseConfig(source).draft;
    const draft = {
      ...before,
      ytdlpEnabled: true,
      ytdlpProxy: "socks5h://user:pass@proxy:1080",
      ytdlpMaxHeight: 0,
      ytdlpMaxFileSizeBytes: 2 * 1024 ** 3,
      ytdlpMaxDurationSeconds: 3600,
      ytdlpConcurrency: 3,
      ytdlpUseSourceThumbnail: false,
    };
    const output = applyVisualFields(source, draft, changedVisualFields(before, draft));
    assert.deepEqual(parseConfig(output).draft, draft);
    const document = configDocument(output);
    assert.equal(document.getIn(["ytdlp", "max_duration"]), 3600);
    assert.equal(document.getIn(["ytdlp", "max_height"]), 0);
    if (source.startsWith("# keep")) assert.ok(output.startsWith("# keep\npreview: { enabled: true }\n"));
  }
});

test("zero limits read as the backend default while a zero max height means unlimited", () => {
  const draft = parseConfig("ytdlp: { max_file_size_bytes: 0, max_duration: 0, max_playlist_items: 0, concurrency: 0, max_height: 0 }\n").draft;
  assert.equal(draft.ytdlpMaxFileSizeBytes, YTDLP_DEFAULTS.ytdlpMaxFileSizeBytes);
  assert.equal(draft.ytdlpMaxDurationSeconds, YTDLP_DEFAULTS.ytdlpMaxDurationSeconds);
  assert.equal(draft.ytdlpMaxPlaylistItems, YTDLP_DEFAULTS.ytdlpMaxPlaylistItems);
  assert.equal(draft.ytdlpConcurrency, YTDLP_DEFAULTS.ytdlpConcurrency);
  assert.equal(draft.ytdlpMaxHeight, 0);
});

test("yt-dlp YAML rejects mismatched types, fractional integers, and out-of-range bounds", () => {
  for (const source of [
    "ytdlp: []",
    "ytdlp: { enabled: yes }",
    "ytdlp: { proxy: 7890 }",
    "ytdlp: { max_height: '1080' }",
    "ytdlp: { max_height: -1 }",
    "ytdlp: { max_file_size_bytes: -1 }",
    "ytdlp: { max_duration: -60 }",
    "ytdlp: { max_playlist_items: -5 }",
    "ytdlp: { concurrency: 1.5 }",
    "ytdlp: { concurrency: -1 }",
    "ytdlp: { concurrency: 4 }",
    "ytdlp: { use_source_thumbnail: 1 }",
  ]) {
    assert.throws(() => parseConfig(source), /ytdlp/);
  }
});
