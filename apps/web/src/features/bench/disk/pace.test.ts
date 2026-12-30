import { expect, test } from "bun:test"

import { paceOf, sampled, type Sample } from "./pace"

test("the pace is that of the last moments, and nothing is told of one that stands still", () => {
  let samples: Sample[] = []
  // Fast for a while, then 100 a second.
  for (const [at, done] of [
    [0, 0],
    [2000, 8000],
    [4000, 8200],
    [10_000, 8800],
    [12_000, 9000],
  ] as const)
    samples = sampled(samples, { at, done })
  expect(paceOf(samples, 10_000)).toEqual({ perSecond: 100, left: 10 })
  expect(
    paceOf(
      [
        { at: 0, done: 5 },
        { at: 9000, done: 5 },
      ],
      10,
    ),
  ).toBeUndefined()
})
