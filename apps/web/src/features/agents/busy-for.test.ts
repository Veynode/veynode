import { expect, test } from "bun:test"

import { busyFor } from "./busy-for"

test("how long a chat works is said by its largest part, from the first whole minute on", () => {
  const minute = 60_000
  const said = [minute - 1, minute, 60 * minute - 1, 60 * minute, 24 * 60 * minute - 1, 49 * 60 * minute].map(busyFor)
  expect(said).toEqual([undefined, "1m", "59m", "1h", "23h", "2d"])
})
