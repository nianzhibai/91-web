import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_DRAFT,
  applyVisualFields,
  changedVisualFields,
  configDocument,
  parseConfig,
  type SettingsDraft,
  type VisualField,
} from "../src/admin/settings/configYaml";
import { buildConfigDiff } from "../src/admin/settings/configDiff";

const nightlyDisabled = new Set<VisualField>(["nightlyDisabled"]);
const nightlyStartTime = new Set<VisualField>(["nightlyStartTime"]);

test("log max total size defaults to 30 MB and validates integer bounds", () => {
  assert.equal(DEFAULT_DRAFT.logMaxTotalSizeMB, 30);
  assert.equal(parseConfig("").draft.logMaxTotalSizeMB, 30);
  assert.equal(parseConfig("logging: { max_total_size_mb: 30 }").draft.logMaxTotalSizeMB, 30);
  assert.equal(parseConfig("logging: { max_total_size_mb: 256 }").draft.logMaxTotalSizeMB, 256);
  assert.equal(parseConfig("logging: { max_total_size_mb: 500 }").draft.logMaxTotalSizeMB, 500);
  assert.equal(parseConfig("logging: { max_total_size_mb: 0 }").draft.logMaxTotalSizeMB, 30);
  for (const invalid of [-1, 29, 501, 30.5, '"30"']) {
    assert.throws(
      () => parseConfig(`logging:\n  max_total_size_mb: ${invalid}\n`),
      /logging\.max_total_size_mb 必须是 30-500 之间的整数/
    );
  }
  assert.throws(() => parseConfig("logging: true\n"), /logging 必须是映射对象/);
  assert.throws(() => parseConfig("logging: []\n"), /logging 必须是映射对象/);
});

function settingsDraft(overrides: Partial<SettingsDraft> = {}): SettingsDraft {
  return { ...DEFAULT_DRAFT, ...overrides };
}

function updateNightlyDisabled(source: string, value = true) {
  return applyVisualFields(
    source,
    settingsDraft({ nightlyDisabled: value }),
    nightlyDisabled
  );
}

function updateStartTime(source: string, value = "02:00") {
  return applyVisualFields(
    source,
    settingsDraft({ nightlyStartTime: value }),
    nightlyStartTime
  );
}

test("visual config updates only the start_time scalar in the original YAML", () => {
  const source = [
    "scanner:",
    '  video_extensions: [".mp4", ".mkv", ".mov", ".webm", ".avi"]',
    "nightly:",
    "  # keep the schedule comment",
    "  start_time: 01:00 # hot reload",
    "preview:",
    '  ffmpeg_path: "ffmpeg"',
    "",
  ].join("\n");

  const updated = updateStartTime(source);
  assert.equal(
    updated,
    source.replace("start_time: 01:00", "start_time: 02:00")
  );

  const diff = buildConfigDiff(source, updated);
  assert.equal(diff.additions, 1);
  assert.equal(diff.deletions, 1);
  assert.deepEqual(
    diff.hunks.flatMap((hunk) => hunk.lines)
      .filter((line) => line.kind !== "context")
      .map((line) => line.content),
    ["  start_time: 01:00 # hot reload", "  start_time: 02:00 # hot reload"]
  );
});

test("visual config preserves scalar quoting and CRLF line endings", () => {
  assert.equal(
    updateStartTime('nightly:\n  start_time: "01:00" # keep\n'),
    'nightly:\n  start_time: "02:00" # keep\n'
  );
  assert.equal(
    updateStartTime("nightly:\n  start_time: '01:00'\n"),
    "nightly:\n  start_time: '02:00'\n"
  );
  assert.equal(
    updateStartTime("nightly:\r\n  enabled: true\r\ntail: ok\r\n"),
    "nightly:\r\n  enabled: true\r\n  start_time: 02:00\r\ntail: ok\r\n"
  );
});

test("visual config migrates cron_hour in place without reserializing neighbors", () => {
  assert.equal(
    updateStartTime(
      "nightly:\n  # legacy schedule\n  cron_hour: 1 # keep\n  enabled: true\n"
    ),
    "nightly:\n  # legacy schedule\n  start_time: 02:00 # keep\n  enabled: true\n"
  );

  assert.equal(
    updateStartTime(
      "nightly:\n  start_time: 01:00\n  cron_hour: 1\n  enabled: true\n"
    ),
    "nightly:\n  start_time: 02:00\n  enabled: true\n"
  );
});

test("visual config keeps YAML valid for an empty time input without touching other fields", () => {
  const source = 'video_extensions: [".mp4", ".mkv"]\nnightly:\n  start_time: 01:00\n';
  const updated = updateStartTime(source, "");

  assert.equal(
    updated,
    'video_extensions: [".mp4", ".mkv"]\nnightly:\n  start_time: ""\n'
  );
  assert.doesNotThrow(() => configDocument(updated));
});

test("visual config reads and validates the explicit nightly timezone", () => {
  assert.equal(parseConfig("{}\n").draft.nightlyTimezone, "Asia/Shanghai");
  assert.equal(
    parseConfig("nightly:\n  timezone: Asia/Shanghai\n").draft.nightlyTimezone,
    "Asia/Shanghai"
  );
  assert.throws(
    () => parseConfig("nightly:\n  timezone: Local\n"),
    /nightly\.timezone 必须是有效的 IANA 时区名/
  );
  assert.throws(
    () => parseConfig("nightly:\n  timezone: Mars\/Olympus\n"),
    /nightly\.timezone 必须是有效的 IANA 时区名/
  );
});

test("visual config inserts nightly disabled into block, flow, and empty mappings", () => {
  assert.equal(
    updateNightlyDisabled("nightly:\n  start_time: 01:00\ntail: ok\n"),
    "nightly:\n  start_time: 01:00\n  disabled: true\ntail: ok\n"
  );
  assert.equal(
    updateNightlyDisabled("nightly: { start_time: 01:00 }\ntail: ok\n"),
    "nightly: { start_time: 01:00, disabled: true }\ntail: ok\n"
  );
  assert.equal(
    updateNightlyDisabled("nightly:\ntail: ok\n"),
    "nightly:\n  disabled: true\ntail: ok\n"
  );
  assert.equal(
    updateNightlyDisabled("head: ok\n"),
    "head: ok\nnightly:\n  disabled: true\n"
  );
});

test("visual config reads and validates unified generation concurrency", () => {
  assert.equal(parseConfig("{}\n").draft.generationConcurrency, 1);
  assert.equal(
    parseConfig("generation:\n  concurrency: 3\n").draft.generationConcurrency,
    3
  );
  assert.equal(
    parseConfig("generation:\n  concurrency: 5\n").draft.generationConcurrency,
    5
  );
  for (const invalid of [0, -1, 6, 1.5]) {
    assert.throws(
      () => parseConfig(`generation:\n  concurrency: ${invalid}\n`),
      /generation\.concurrency 必须是 1-5 之间的整数/
    );
  }
  assert.throws(
    () => parseConfig('generation:\n  concurrency: "3"\n'),
    /generation\.concurrency 必须是 1-5 之间的整数/
  );
  assert.throws(() => parseConfig("generation: true\n"), /generation 必须是映射对象/);
  assert.throws(() => parseConfig("generation: []\n"), /generation 必须是映射对象/);
});

test("visual config applies multiple missing YAML fields without overlapping edits", () => {
  const fields = new Set<VisualField>([
    "nightlyDisabled",
    "nightlyStartTime",
    "nightlyTimezone",
    "generationConcurrency",
  ]);
  assert.equal(
    applyVisualFields(
      "head: ok\n",
      settingsDraft({
        nightlyDisabled: true,
        nightlyStartTime: "03:30",
        generationConcurrency: 3,
      }),
      fields
    ),
    "head: ok\nnightly:\n  disabled: true\n  start_time: 03:30\n  timezone: Asia/Shanghai\ngeneration:\n  concurrency: 3\n"
  );
});

test("changedVisualFields detects and round-trips every core visual field without disturbing neighbors", () => {
  const source = [
    "# top-level comment",
    "scanner:",
    '  video_extensions: [".mp4", ".mkv"] # keep scanner',
    "generation:",
    "  use_gpu: false # gpu comment",
    "  concurrency: 1",
    "preview:",
    "  enabled: true # preview comment",
    "search:",
    "  match_directory: false",
    "logging:",
    "  max_total_size_mb: 30",
    "nightly:",
    "  # schedule comment",
    "  disabled: false",
    "  start_time: 01:00",
    "  timezone: Asia/Shanghai",
    "",
  ].join("\n");

  const saved = parseConfig(source).draft;
  const unchanged = changedVisualFields(saved, { ...saved });
  assert.equal(unchanged.size, 0);
  assert.equal(applyVisualFields(source, saved, unchanged), source);

  const cases: Array<[VisualField, SettingsDraft[VisualField]]> = [
    ["useGPU", true],
    ["previewEnabled", false],
    ["searchMatchDirectory", true],
    ["logMaxTotalSizeMB", 128],
    ["nightlyDisabled", true],
    ["nightlyStartTime", "03:45"],
    ["nightlyTimezone", "UTC"],
    ["generationConcurrency", 4],
  ];

  for (const [field, value] of cases) {
    const draft = { ...saved, [field]: value };
    const dirty = changedVisualFields(saved, draft);
    assert.deepEqual([...dirty], [field], `expected only ${field} to be dirty`);

    const updated = applyVisualFields(source, draft, dirty);
    assert.deepEqual(parseConfig(updated).draft, draft, `round-trip failed for ${field}`);
    assert.match(updated, /# top-level comment/);
    assert.match(updated, /video_extensions: \[".mp4", ".mkv"\] # keep scanner/);
    assert.match(updated, /# gpu comment/);
    assert.match(updated, /# preview comment/);
    assert.match(updated, /# schedule comment/);

    const diff = buildConfigDiff(source, updated);
    assert.equal(diff.additions, 1, `expected 1 added line for ${field}`);
    assert.equal(diff.deletions, 1, `expected 1 deleted line for ${field}`);
  }
});
