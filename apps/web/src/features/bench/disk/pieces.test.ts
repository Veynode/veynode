import { expect, test } from "bun:test"
import { MOST_PIECE } from "@veynode/protocol"

import { readPieces } from "./pieces"

/** Answers when it is told to, each no more than half of what a piece may have. */
function computer() {
  const asked: { path: string; from: number; answer: () => void }[] = []
  const read = (file: { path: string }, from: number, bytes: number) =>
    new Promise<Uint8Array<ArrayBuffer>>((resolve) => {
      const part = new Uint8Array(Math.min(bytes, MOST_PIECE / 2)).fill(from / (MOST_PIECE / 2) + file.path.length)
      asked.push({ path: file.path, from, answer: () => resolve(part) })
    })
  return { asked, read }
}

const places = (asked: { path: string; from: number }[]) => asked.map(({ path, from }) => [path, from])
/** Until what was answered has been taken. */
const taken = () => new Promise((resolve) => setImmediate(resolve))

test("after a quick one, several are asked for at once, and are put in order however they come", async () => {
  const { asked, read } = computer()
  const files = [
    { path: "a", bytes: MOST_PIECE * 3 },
    { path: "bb", bytes: 0 },
    { path: "ccc", bytes: 3 },
  ]
  let came = 0
  const all = readPieces(files, read, 3, new AbortController().signal, (bytes) => (came += bytes))
  expect(places(asked)).toEqual([["a", 0]])
  // Both halves of the first piece.
  for (let half = 0; half < 2; half++) {
    asked.shift()!.answer()
    await taken()
  }
  expect(places(asked)).toEqual([
    ["a", MOST_PIECE],
    ["a", MOST_PIECE * 2],
    ["ccc", 0],
  ])
  // The last one asked for is answered first.
  let isOver = false
  void all.then(() => (isOver = true))
  while (!isOver) {
    asked.pop()?.answer()
    await taken()
  }
  const [a, bb, ccc] = await all
  expect(a!.map((part) => [part.length, part[0]])).toEqual([1, 2, 3, 4, 5, 6].map((n) => [MOST_PIECE / 2, n]))
  expect(bb).toEqual([])
  expect(ccc!.map((part) => part.length)).toEqual([3])
  expect(came).toBe(MOST_PIECE * 3 + 3)
})

test("on a slow line one is asked for after the other", async () => {
  let [time, running, most] = [0, 0, 0]
  const read = async (_: unknown, __: number, bytes: number) => {
    most = Math.max(most, ++running)
    await taken()
    running--
    time += 5000
    return new Uint8Array(bytes)
  }
  const files = [{ path: "a", bytes: MOST_PIECE * 3 }]
  await readPieces(
    files,
    read,
    4,
    new AbortController().signal,
    () => {},
    () => time,
  )
  expect(most).toBe(1)
})

test("once a file has changed, nothing more is asked for", async () => {
  let asked = 0
  const read = async () => new Uint8Array(++asked === 1 ? MOST_PIECE : 0)
  const files = [{ path: "a", bytes: MOST_PIECE * 9 }]
  await expect(readPieces(files, read, 2, new AbortController().signal, () => {})).rejects.toThrow("was changed")
  await taken()
  expect(asked).toBe(3)
})
