import { expect, test } from "bun:test"

import { notLoaded, type SessionView } from "./session-view"
import { Drawn } from "./use-session"

const view = (): SessionView => ({ ...notLoaded, loaded: true })

test("a chat at rest stays as it is, has the newest once it goes on, and waits only once its log is here", () => {
  const drawn = new Drawn()
  const waits = () => false
  const [first, second, third] = [view(), view(), view()]
  expect(drawn.next("a", notLoaded, true, waits)).toBe(notLoaded)
  expect(drawn.next("a", first, true, waits)).toBe(first)
  expect(drawn.next("a", second, true, waits)).toBe(first)
  expect(drawn.next("a", second, true, () => true)).toBe(second)
  expect(drawn.next("a", third, true, waits)).toBe(second)
  expect(drawn.next("a", third, false, waits)).toBe(third)
  expect(drawn.next("b", first, true, waits)).toBe(first)
})
