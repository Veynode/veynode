import { expect, test } from "bun:test"

import { hasWindowButtons } from "./window-buttons"

const ipad = (version: number, standalone = true) => ({
  userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version}.3 Safari/605.1.15`,
  maxTouchPoints: 5,
  standalone,
})
const screen = { width: 1210, height: 834 }
const half = { width: 600, height: 834 }

test("only an app of an iPad that is in a window has buttons over its corner", () => {
  expect(hasWindowButtons(ipad(27), half, screen)).toBe(true)
  expect(hasWindowButtons(ipad(27), { width: 1210, height: 700 }, screen)).toBe(true)
  expect(hasWindowButtons(ipad(27), screen, screen)).toBe(false)
  expect(hasWindowButtons(ipad(27), { width: 834, height: 1210 }, screen)).toBe(false)
  expect(hasWindowButtons(ipad(27, false), half, screen)).toBe(false)
  expect(hasWindowButtons(ipad(18), half, screen)).toBe(false)
  expect(hasWindowButtons({ ...ipad(27), maxTouchPoints: 0 }, half, screen)).toBe(false)
})
