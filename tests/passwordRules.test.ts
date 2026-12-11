import assert from "node:assert/strict";
import test from "node:test";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, NEW_PASSWORD_PLACEHOLDER, validatePassword } from "../src/lib/passwordRules.ts";

test("password rule mirrors the backend policy and ignores empty input", () => {
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  assert.equal(MAX_PASSWORD_LENGTH, 64);
  assert.equal(validatePassword(""), "");
  assert.equal(validatePassword("a".repeat(7)), "密码至少 8 位");
  assert.equal(validatePassword("a".repeat(8)), "");
  assert.equal(validatePassword("a".repeat(64)), "");
  assert.equal(validatePassword("a".repeat(65)), "密码过长");
  assert.equal(NEW_PASSWORD_PLACEHOLDER, "至少 8 位");
});

test("password length counts characters, and multi-byte input respects the bcrypt cap", () => {
  assert.equal(validatePassword("密".repeat(7)), "密码至少 8 位");
  assert.equal(validatePassword("密".repeat(8)), "");
  // Astral characters are one character each, not two UTF-16 units.
  assert.equal(validatePassword("😀".repeat(7)), "密码至少 8 位");
  assert.equal(validatePassword("密".repeat(25)), "密码过长");
});
