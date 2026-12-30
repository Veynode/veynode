import { expect, test } from "bun:test"

import {
  APP_WIDTH,
  appHeight,
  heightFor,
  homeOf,
  landing,
  pageForm,
  PICTURE,
  readPlace,
  sizeOf,
  wayHome,
  widthOf,
} from "./float-place"

const room = { left: 300, top: 50, width: 800, height: 600 }
const box = (left: number, top: number) => ({ left, top, width: 320, height: 200 })
const UPRIGHT = { shape: APP_WIDTH / appHeight(undefined) }
const still = { x: 0, y: 0 }

test("a window that is let go goes to the nearer side at the height it has, or to where it was thrown", () => {
  expect(landing(box(760, 250), still, room, "right")).toEqual({ side: "right", at: 0.5, isAway: false })
  expect(landing(box(320, 65), still, room, "right")).toEqual({ side: "left", at: 0, isAway: false })
  expect(landing(box(320, 440), still, room, "right").at).toBe(1)
  expect(landing(box(760, 60), { x: -2, y: 5 }, room, "right")).toEqual({ side: "left", at: 1, isAway: false })
})

test("one that is pushed over the edge is put away there", () => {
  expect(landing(box(1000, 60), still, room, "right")).toMatchObject({ side: "right", isAway: true })
  expect(landing(box(120, 60), still, room, "right")).toMatchObject({ side: "left", isAway: true })
  expect(landing(box(880, 60), still, room, "right").isAway).toBe(false)
})

test("a throw puts it away only at the side where it was, and else to the other side", () => {
  const thrown = { x: -3, y: 0 }
  expect(landing(box(500, 60), thrown, room, "right")).toMatchObject({ side: "left", isAway: false })
  expect(landing(box(500, 60), thrown, room, "left")).toMatchObject({ side: "left", isAway: true })
})

test("it takes the empty room beside the talk until the person chooses a size", () => {
  expect(widthOf(PICTURE, false, undefined, { width: 1000, height: 700 })).toBe(320)
  expect(widthOf(PICTURE, false, undefined, { width: 1600, height: 700 })).toBe(376)
  expect(widthOf(PICTURE, false, 1.5, { width: 1600, height: 700 })).toBe(480)
  expect(sizeOf(PICTURE, false, 480)).toBe(1.5)
})

test("it is never larger than its room", () => {
  expect(widthOf(PICTURE, true, 9, { width: 390, height: 700 })).toBe(366)
  expect(widthOf(UPRIGHT, false, 9, { width: 1600, height: 393 })).toBe(300)
})

test("an App is as high as it says, within bounds, and one that is wide gets the width of a screen", () => {
  expect([undefined, null, 40, 250, 900].map(appHeight)).toEqual([480, 480, 160, 250, 480])
  const wide = { shape: APP_WIDTH / 250 }
  expect(widthOf(UPRIGHT, true, undefined, { width: 390, height: 700 })).toBe(150)
  expect(widthOf(wide, true, undefined, { width: 390, height: 700 })).toBe(180)
})

test("the window of a page has its shape, so that all of a phone's is seen", () => {
  const phone = pageForm({ width: 402, height: 874 })
  expect(phone.shape).toBeCloseTo(402 / 874)
  expect(widthOf(phone, false, undefined, { width: 1000, height: 700 })).toBe(240)
  expect(widthOf(phone, false, undefined, { width: 1000, height: 433 })).toBe(184)
  expect(pageForm({ width: 200, height: 4000 }).shape).toBeCloseTo(9 / 21)
  expect(pageForm(undefined)).toBe(PICTURE)
})

test("where it is at rest is where the page lays it out", () => {
  const width = 200
  const free = room.height - heightFor(width, PICTURE.shape)
  expect(homeOf({ side: "left", at: 0 }, width, PICTURE, room)).toEqual({ x: 312, y: 50 })
  expect(homeOf({ side: "right", at: 0.5 }, width, PICTURE, room)).toEqual({ x: 888, y: 50 + free / 2 })
})

test("what was saved may be anything", () => {
  expect(readPlace("top left")).toEqual({ side: "right", at: 0, size: undefined })
  expect(readPlace({ side: "left", at: 7, size: -1 })).toEqual({ side: "left", at: 1, size: undefined })
})

test("it comes home from where it was let go", () => {
  const { translate, duration } = wayHome({ x: 100, y: -40 }, { x: 1, y: 0 })
  expect(translate[0]).toBe("100px -40px")
  // On with the finger at first.
  expect(Number.parseFloat(translate[1]!)).toBeGreaterThan(100)
  expect(translate.at(-1)).toBe("0px 0px")
  expect(duration).toBeLessThan(1000)
})
