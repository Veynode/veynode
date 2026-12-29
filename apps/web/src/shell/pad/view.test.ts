import { expect, test } from "bun:test"

import { fullScale, lookAt, pushView, seenOf } from "./view"

const frame = { width: 400, height: 800 }
const picture = { width: 3200, height: 1600 }

test("the picture follows the pointer only when that comes near an edge, and never past its own", () => {
  const full = fullScale(frame, picture)
  const first = lookAt(frame, picture, { x: 0.5, y: 0.5 }, full)
  expect(first).toEqual({ scale: 0.5, left: -600, top: 0 })
  expect(lookAt(frame, picture, { x: 0.55, y: 0.5 }, full, first)).toEqual(first)
  expect(lookAt(frame, picture, { x: 0.6, y: 0.5 }, full, first).left).toBe(-660)
  expect(lookAt(frame, picture, { x: 1, y: 1 }, full, first).left).toBe(-1200)
})

test("the pointer stays where it is while the picture gets larger, and all of it is the least", () => {
  const at = { x: 0.5, y: 0.5 }
  const first = lookAt(frame, picture, at, 0.5)
  const { scale, left, top } = lookAt(frame, picture, at, 0.75, first)
  expect([left + at.x * picture.width * scale, top + at.y * picture.height * scale]).toEqual([200, 400])
  expect(lookAt(frame, picture, at, 0, first)).toEqual({ scale: 0.125, left: 0, top: 300 })
})

test("a mouse brings in what is out of the frame only on its way to that edge, and has all of it there", () => {
  const view = { scale: 0.5, left: -600, top: 0 }
  const go = (from: number, to: number) => pushView(frame, picture, view, { x: from, y: 400 }, { x: to, y: 400 }).left
  expect(go(200, 100)).toBe(-600)
  expect(go(200, 30)).toBe(-300)
  expect(go(30, 0)).toBe(-0)
  expect(go(10, 50)).toBe(-600)
  expect(go(200, 370)).toBe(-900)
  expect(go(370, 400)).toBe(-1200)
  // It is not pushed out of the frame where all of it is seen.
  expect(pushView(frame, picture, view, { x: 200, y: 400 }, { x: 200, y: 0 }).top).toBe(0)
})

test("what is seen of a picture is where it is drawn, and no more than the frame has", () => {
  const [frame, picture] = [
    { width: 400, height: 300 },
    { width: 1600, height: 1000 },
  ]
  expect(seenOf(frame, picture, undefined)).toEqual({
    part: { x: 0, y: 0, width: 1600, height: 1000 },
    place: { x: 0, y: 25, width: 400, height: 250 },
  })
  expect(seenOf(frame, picture, { scale: 0.5, left: -100, top: -50 })).toEqual({
    part: { x: 200, y: 100, width: 800, height: 600 },
    place: { x: 0, y: 0, width: 400, height: 300 },
  })
})
