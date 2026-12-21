import assert from "node:assert/strict";
import test from "node:test";
import { validatePassword } from "../src/lib/passwordRules.ts";

test("password length counts characters, and multi-byte input respects the bcrypt cap", () => {
  assert.equal(validatePassword(""), "");
  assert.equal(validatePassword("密".repeat(7)), "密码至少 8 位");
  assert.equal(validatePassword("密".repeat(8)), "");
  // Astral characters are one character each, not two UTF-16 units.
  assert.equal(validatePassword("😀".repeat(7)), "密码至少 8 位");
  assert.equal(validatePassword("密".repeat(25)), "密码过长");
});
