import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { touch } from "./touch"
import { EARLY_MS, HOLD_MS } from "./trackpad"

let did: string[] = []
const on = () => {
  did = []
  return touch({
    click: (button, { x, y }) => did.push(`click ${button} at ${x} ${y}`),
    over: ({ x, y }, two) => did.push(`${two ? "both over" : "over"} ${x} ${y}`),
    scroll: (x, y) => did.push(`scroll ${x} ${y}`),
    stay: ({ x, y }) => did.push(`stay ${x} ${y}`),
    drag: ({ x, y }) => did.push(`drag ${x} ${y}`),
    leave: (dragged) => did.push(dragged ? "drop" : "leave"),
    pan: (x, y) => did.push(`pan ${x} ${y}`),
    look: (x, y, by) => did.push(`look ${x} ${y} ${by}`),
    swipe: (way) => did.push(`swipe ${way}`),
  })
}

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

test("a tap clicks where it is, and one that moves scrolls what it began on", () => {
  const picture = on()
  picture.down(1, { x: 10, y: 10 })
  picture.move(1, { x: 12, y: 12 })
  picture.up(1, false)
  picture.down(1, { x: 50, y: 50 })
  picture.move(1, { x: 50, y: 30 })
  jest.advanceTimersByTime(HOLD_MS)
  picture.up(1, false)
  expect(did).toEqual(["click 1 at 10 10", "over 50 50", "scroll 0 20"])
})

test("a finger that rolls over its tip clicks, and scrolls nothing", () => {
  const picture = on()
  picture.down(1, { x: 10, y: 10 })
  picture.move(1, { x: 10, y: 18 })
  picture.up(1, false)
  expect(did).toEqual(["click 1 at 10 10"])
})

test("a finger that stays is a right click, or drags once it moves, and a lost one is neither", () => {
  const picture = on()
  for (const then of ["leaves", "moves", "is lost"]) {
    did.push(then)
    picture.down(1, { x: 10, y: 10 })
    jest.advanceTimersByTime(HOLD_MS)
    if (then === "moves") picture.move(1, { x: 40, y: 10 })
    picture.up(1, then === "is lost")
  }
  expect(did).toEqual([
    ...["leaves", "stay 10 10", "leave", "click 3 at 10 10"],
    ...["moves", "stay 10 10", "drag 40 10", "drop"],
    ...["is lost", "stay 10 10", "leave"],
  ])
})

test("a finger that rolls and then stays is a right click", () => {
  const picture = on()
  picture.down(1, { x: 100, y: 100 })
  picture.move(1, { x: 107, y: 100 })
  jest.advanceTimersByTime(HOLD_MS)
  picture.move(1, { x: 107.3, y: 100 })
  picture.up(1, false)
  expect(did).toEqual(["stay 100 100", "leave", "click 3 at 100 100"])
})

test("two fingers tap for the other button, or move the picture, and the one that is left does nothing", () => {
  const picture = on()
  picture.down(1, { x: 0, y: 0 })
  picture.down(2, { x: 100, y: 0 })
  picture.up(1, false)
  picture.up(2, false)
  expect(did).toEqual(["click 3 at 0 0"])
  did = []
  picture.down(1, { x: 0, y: 0 })
  picture.down(2, { x: 100, y: 0 })
  picture.move(1, { x: 0, y: 10 })
  picture.move(2, { x: 100, y: 10 })
  picture.move(2, { x: 100, y: 30 })
  picture.up(2, false)
  picture.move(1, { x: 0, y: 90 })
  jest.advanceTimersByTime(HOLD_MS)
  picture.up(1, false)
  expect(did).toEqual(["both over 50 0", "pan 0 5", "pan 0 10"])
  did = []
  picture.down(1, { x: 0, y: 0 })
  picture.down(2, { x: 100, y: 0 })
  picture.move(2, { x: 200, y: 0 })
  expect(did).toEqual(["look 50 0 2"])
})

test("three that land together swipe once the first leaves, and one that comes late is not counted", () => {
  const picture = on()
  const land = () => [1, 2, 3].forEach((id) => picture.down(id, { x: id * 50, y: 200 }))
  const leave = () => [1, 2, 3].forEach((id) => picture.up(id, false))
  land()
  for (const id of [1, 2, 3]) picture.move(id, { x: id * 50, y: 100 })
  leave()
  land()
  leave()
  expect(did).toEqual(["swipe up"])
  did = []
  picture.down(1, { x: 50, y: 200 })
  picture.down(2, { x: 100, y: 200 })
  jest.advanceTimersByTime(EARLY_MS + 1)
  picture.down(3, { x: 150, y: 200 })
  for (const id of [1, 2, 3]) picture.move(id, { x: id * 50, y: 100 })
  leave()
  expect(did).not.toContain("swipe up")
})
