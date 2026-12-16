import assert from "node:assert/strict";
import test from "node:test";
import { formatCount, formatVideoDuration, formatViewCount } from "../src/lib/format.ts";

test("card duration uses a compact clock and carries minute-based API durations", () => {
  assert.equal(formatVideoDuration("00:00"), "0:00");
  assert.equal(formatVideoDuration("07:01"), "7:01");
  assert.equal(formatVideoDuration("90:15"), "1:30:15");
  assert.equal(formatVideoDuration("1:07:01"), "1:07:01");
  assert.equal(formatVideoDuration("123:59:59"), "123:59:59");
});

test("an unavailable or malformed duration retains its label", () => {
  for (const value of ["", "--:--", "unknown", "00:99", "-1:00", "9999999999999999999:00"]) {
    assert.equal(formatVideoDuration(value), value);
  }
});

test("card view counts use compact K/M/B units without rounding up", () => {
  assert.equal(formatViewCount(0), "0");
  assert.equal(formatViewCount(999), "999");
  assert.equal(formatViewCount(1000), "1K");
  assert.equal(formatViewCount(1234), "1.2K");
  assert.equal(formatViewCount(12_345), "12.3K");
  assert.equal(formatViewCount(99_999), "99.9K");
  assert.equal(formatViewCount(329_456), "329K");
  assert.equal(formatViewCount(999_999), "999K");
  assert.equal(formatViewCount(1_000_000), "1M");
  assert.equal(formatViewCount(1_150_000), "1.1M");
  assert.equal(formatViewCount(24_650_000), "24.6M");
  assert.equal(formatViewCount(123_456_789), "123M");
  assert.equal(formatViewCount(1_234_567_890), "1.2B");
  assert.equal(formatViewCount(undefined), "0");
  assert.equal(formatViewCount(-1), "0");
  assert.equal(formatCount(329_456), "329K");
  assert.equal(formatCount(24_650_000), "24.6M");
});
