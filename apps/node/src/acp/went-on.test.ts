import { expect, test } from "bun:test";

import { wentOn } from "./went-on";

const minute = 60_000;

test("a chat that goes on in another program comes up when it is done there, not with each word", () => {
  const chat = { updatedAt: 100 * minute };
  expect(wentOn(chat, 101 * minute, false)).toEqual({ updatedAt: 101 * minute });
  expect(wentOn(chat, 101 * minute, true)).toEqual({ updatedAt: 101 * minute, endedAt: 101 * minute });
  // Where nobody knows whether it is done: once, as it goes on after a rest.
  expect(wentOn(chat, 101 * minute, undefined)).toEqual({ updatedAt: 101 * minute });
  expect(wentOn(chat, 200 * minute, undefined)).toEqual({ updatedAt: 200 * minute, endedAt: 200 * minute });
});
