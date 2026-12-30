import { emptyTimeline, type Timeline } from "@veynode/chat/log"
import { expect, test } from "bun:test"

import { openAt } from "../../../data/reading"
import { opensAtNews } from "./opens-at"

const items = [
  { id: "a", seq: 1, kind: "prompt" },
  { id: "b", seq: 2, kind: "text" },
  { id: "c", seq: 3, kind: "prompt" },
  { id: "d", seq: 4, kind: "prompt", waited: true },
  { id: "e", seq: 5, kind: "text" },
]
const timeline = { ...emptyTimeline, items } as Timeline

test("an unseen answer opens at the prompt that began it, unless the reader has a place", () => {
  expect(opensAtNews("s", timeline, false)).toBeUndefined()
  expect(opensAtNews("s", timeline, true)?.key).toBe("c")
  openAt("s", 2)
  expect(opensAtNews("s", timeline, true)?.key).toBe("b")
})
