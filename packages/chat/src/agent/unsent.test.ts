import { expect, test } from "bun:test"

import { attachPath } from "./attachments"
import { hadArrived, haveSent, nothingUnsent, promptOf, type Sending, type Unsent } from "./unsent"

test("messages that fail together come back in the order they were written, whichever fails first", () => {
  const [one, two]: Sending[] = [
    { text: "one", attached: [], named: [{ name: "one", kind: "computer", on: "mini" }] },
    { text: "two", attached: [] },
  ]
  const both: Unsent = { ...nothingUnsent, text: "three", sending: [one!, two!] }
  for (const [first, last] of [
    [one!, two!],
    [two!, one!],
  ])
    expect(haveSent(haveSent(both, first!, false), last!, false).text).toBe("one\ntwo\nthree")
  expect(haveSent(haveSent(both, one!, false), two!, true)).toEqual({
    ...nothingUnsent,
    text: "one\nthree",
    named: one!.named,
  })
})

test("words that came back and had arrived after all go, and nothing else that is in the composer", () => {
  const [file, other] = [attachPath("/a"), attachPath("/b")]
  const sent = promptOf({ text: "deploy it", attached: [file] })
  const back: Unsent = { ...nothingUnsent, text: "deploy it", attached: [file] }
  expect(hadArrived(back, sent)).toEqual(nothingUnsent)
  expect(hadArrived({ ...back, text: "deploy it\nand tell me", attached: [file, other] }, sent)).toMatchObject({
    text: "and tell me",
    attached: [other],
  })
  for (const changed of [
    { ...back, text: "deploy it not" },
    { ...back, attached: [other] },
    { ...back, attached: [] },
  ])
    expect(hadArrived(changed, sent)).toBe(changed)
  // It waits for another one that is still on its way, to come back with it.
  const one: Sending = { text: "deploy it", attached: [file], failed: true }
  const two: Sending = { text: "two", attached: [] }
  expect(hadArrived({ ...nothingUnsent, sending: [one, two] }, sent).sending).toEqual([two])
})
