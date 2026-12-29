import type { Route } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { pictureLog } from "./picture-log"

/** Pictures for so many seconds, 60 in each. The clock of the other computer goes a little faster. */
function watch() {
  const said: string[] = []
  const way: { now: Route | null } = { now: { by: "straight", ms: 62.4 } }
  const log = pictureLog(
    (what) => said.push(what),
    () => way.now,
  )
  let now = 1000
  const pass = (seconds: number, lateOf: (at: number) => number = () => 0) => {
    for (let at = 0; at < seconds * 60; at++) log.came((now += 1000 / 60) * 1.00005 + 5e9 - lateOf(at), now)
  }
  return { said, way, log, pass }
}

test("good times are noted once for each way, and each part with late pictures", () => {
  const { said, way, log, pass } = watch()
  pass(3600)
  expect(said).toEqual(["screen (straight 62 ms): 1800 pictures in 30 s, 0/0/0 ms late"])
  pass(60, (at) => (at % 10 === 0 ? 900 : 0))
  expect(said.length).toBeWithin(2, 5)
  expect(said.at(-1)).toMatch(/ 0\/900\/900 ms late$/)
  way.now = { by: "relay" }
  pass(31)
  log.ended()
  expect(said.at(-1)).toMatch(/^screen \(relay\): \d+ pictures in 30 s, 0\/0\/0 ms late$/)
  // Slower from then on, but as even as before.
  way.now = { by: "straight" }
  pass(60, () => 400)
  expect(said.at(-1)).toMatch(/^screen \(straight\): \d+ pictures in 30 s, 0\/0\/0 ms late$/)
  const { length } = said
  for (let stream = 0; stream < 100; stream++) {
    log.paused()
    pass(5)
  }
  log.ended()
  expect(said.length).toBe(length)
})
