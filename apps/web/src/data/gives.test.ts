import { expect, test } from "bun:test"

import { Gives } from "./gives"
import { pageHasWork } from "./page-work"

test("a node gets the piece it asks for, and again on the next connection", async () => {
  const asked: [method: string, params: object][] = []
  const sent: [channel: number, payload: Uint8Array][] = []
  const gives = new Gives(
    (method, params) => {
      asked.push([method, params])
      return Promise.resolve(null) as Promise<never>
    },
    (channel, payload) => sent.push([channel, payload]),
  )
  const files = new Map([["app/a.txt", new File(["hello"], "a.txt")]])
  const { from, close } = gives.open("copy", { items: [{ path: "app/a.txt", bytes: 5, changed: 1 }], files })
  const { channel } = from
  await gives.hear(channel, { id: 258, path: "app/a.txt", from: 1, bytes: 3 })
  expect(sent).toEqual([[channel, new Uint8Array([0, 0, 1, 2, 1, ...new TextEncoder().encode("ell")])]])
  gives.online()
  expect(asked).toEqual([["disk/give", { id: "copy", channel }]])
  // Loaded anew, the page would have the files no more.
  expect(pageHasWork()).toBe(true)
  close()
  expect(pageHasWork()).toBe(false)
  gives.online()
  await gives.hear(channel, { id: 259, path: "app/a.txt", from: 0, bytes: 1 })
  expect(sent).toHaveLength(1)
  expect(asked.map(([method]) => method)).toEqual(["disk/give", "channel/close"])
})
