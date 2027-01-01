import { expect, test } from "bun:test"
import { stableEnd } from "./places"

const left = { direction: "ltr", textAlign: "start" }

test("the word being edited can wrap, but marks before a completed word stay put", () => {
  expect(stableEnd("@chat hello w", "@chat hello world", left)).toBe("@chat".length)
  expect(stableEnd("@chat hello world! ", "@chat hello world! next", left)).toBe("@chat".length)
  expect(stableEnd("@chat hello", "@chat hi", left)).toBe(0)
  expect(stableEnd("@chat hello w", "@chat hello world", { ...left, textAlign: "center" })).toBe(0)
})

test("a run of Han characters separates earlier marks from punctuation that can wrap with the edit", () => {
  const text = "@chat 请核对，"
  expect(stableEnd(text, text + "看看", left)).toBe("@chat ".length)
  expect(stableEnd("@chat 核对", "@chat 核对。", left)).toBe(0)
  expect(stableEnd(text, "@chat 请修改，", left)).toBe(0)
  expect(stableEnd(text, text + "אבג", left)).toBe(0)
})

test("adding or removing RTL text can change measurements even before a line break", () => {
  const text = "@chat /plan\nplain text "
  expect(stableEnd(text, text + "abc", { ...left, direction: "rtl" })).toBe(text.indexOf("\n") + 1)
  expect(stableEnd(text, text + "你好", left)).toBe(text.indexOf("\n") + 1)
  expect(stableEnd(text, text + "אבג", left)).toBe(0)
  expect(stableEnd(text + "אבג", text, left)).toBe(0)
})
