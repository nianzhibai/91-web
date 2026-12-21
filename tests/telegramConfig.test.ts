import assert from "node:assert/strict";
import test from "node:test";
import { parseTelegramUserIDs } from "../src/admin/telegram/config";

test("Telegram user ID parsing rejects usernames and unsafe integers", () => {
  assert.deepEqual(parseTelegramUserIDs("123, 456\n123"), [123, 456]);
  for (const value of ["@name", "-1", "0", "1.5", "9007199254740992"])
    assert.throws(() => parseTelegramUserIDs(value));
});
