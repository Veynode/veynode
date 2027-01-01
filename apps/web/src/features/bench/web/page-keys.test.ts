import { expect, jest, test } from "bun:test"

import { PageKeys } from "./page-keys"

const SHIFT = 8
const META = 4

function pressed(isMac = true) {
  const told: string[] = []
  const keys = new PageKeys({
    isMac,
    tell: (_method, params) => {
      const { type, key, modifiers, autoRepeat } = params as Record<string, string | number | boolean>
      told.push(`${type === "keyUp" ? "-" : autoRepeat ? "*" : "+"}${String(key)} ${String(modifiers)}`)
    },
  })
  return { keys, told }
}

test("a modifier that was tapped is down for one key", () => {
  const { keys, told } = pressed()
  keys.hold("ShiftLeft")
  keys.press(["ArrowLeft"])
  keys.press(["ArrowLeft"])
  expect(told).toEqual([
    `+Shift ${SHIFT}`,
    `+ArrowLeft ${SHIFT}`,
    `-ArrowLeft ${SHIFT}`,
    "-Shift 0",
    "+ArrowLeft 0",
    "-ArrowLeft 0",
  ])
})

test("a second tap lets go of it", () => {
  const { keys, told } = pressed()
  keys.hold("MetaLeft")
  expect(keys.held()).toEqual(["MetaLeft"])
  keys.hold("MetaLeft")
  expect(keys.bits()).toBe(0)
  expect(told).toEqual([`+Meta ${META}`, "-Meta 0"])
})

test("a key under a finger repeats, and is let go of once", () => {
  jest.useFakeTimers()
  const { keys, told } = pressed()
  const up = keys.down(["ArrowDown"])
  jest.advanceTimersByTime(170)
  keys.release()
  up()
  jest.advanceTimersByTime(500)
  jest.useRealTimers()
  expect(told).toEqual(["+ArrowDown 0", "*ArrowDown 0", "*ArrowDown 0", "-ArrowDown 0"])
})

test("the word of an input method goes first", () => {
  const { keys, told } = pressed()
  keys.finishWord = () => void told.push("word")
  keys.press(["Escape"])
  expect(told).toEqual(["word", "+Escape 0", "-Escape 0"])
})
