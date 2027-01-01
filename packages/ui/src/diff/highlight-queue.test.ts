import { afterEach, expect, jest, test } from "bun:test"

import { type Coloured, tokensOf } from "./coloured"
import type { Answer, Question } from "./highlight-queue"

/** A worker that answers when it is told to. */
class FakeWorker extends EventTarget {
  asked: string[] = []
  ended = false
  postMessage = ({ text }: Question) => void this.asked.push(text)
  terminate = () => void (this.ended = true)
  answer = (colours: Answer) => this.dispatchEvent(new MessageEvent("message", { data: colours }))
}

afterEach(() => void jest.useRealTimers())

let number = 0
/** The queue anew, without the worker of the test before. */
async function queueWith(start?: () => FakeWorker) {
  const queue: typeof import("./highlight-queue") = await import(`./highlight-queue?${number++}`)
  if (start) queue.highlightWith(start as unknown as () => Worker)
  return (text: string, growing = false, theme?: Question["theme"], extension = "json") =>
    queue.colourLater(extension, text, growing, theme)
}
const spelled = (coloured: Coloured | undefined) =>
  coloured &&
  tokensOf(coloured, 0)!
    .map(({ content }) => content)
    .join("")
/** One line in one piece. */
const lines = (text: string): Answer => ({
  looks: [{}],
  starts: Uint32Array.of(0),
  upTo: Uint32Array.of(1),
  pieces: Uint32Array.of(text.length, 0),
})

test("texts are coloured one after the other, and of one that is being written only its last state", async () => {
  const worker = new FakeWorker()
  const colour = await queueWith(() => worker)
  const all = [
    colour("a", true),
    colour("ab", true),
    colour("x", true),
    colour("abc", true),
    colour("abcd"),
    colour("y"),
  ]
  expect(worker.asked).toEqual(["a"])
  for (const text of ["a", "x", "abcd", "y"]) {
    expect(worker.asked.at(-1)).toBe(text)
    worker.answer(lines(text))
  }
  expect((await Promise.all(all)).map(spelled)).toEqual(["a", undefined, "x", undefined, "abcd", "y"])
})

test("readers share running and waiting jobs, and a finished copy survives the next edit", async () => {
  const worker = new FakeWorker()
  const colour = await queueWith(() => worker)
  const first = colour("first", true)
  const another = colour("first")
  const growing = colour("a", true)
  const saved = colour("a")
  const edit = colour("ab", true)
  worker.answer(lines("first"))
  expect(await first).toBe(await another)
  expect(await colour("first")).toBe(await first)
  expect(worker.asked).toEqual(["first", "a"])
  worker.answer(lines("a"))
  worker.answer(lines("ab"))
  expect(await growing).toBe(await saved)
  expect(spelled(await edit)).toBe("ab")
  expect(worker.asked).toEqual(["first", "a", "ab"])
})

test("matching text with another theme or language has its own answer", async () => {
  const worker = new FakeWorker()
  const colour = await queueWith(() => worker)
  const theme = { id: "dark", source: {} }
  const all = [
    colour("a"),
    colour("a", false, theme),
    colour("a", false, { ...theme }),
    colour("a", false, theme, "ts"),
  ]
  worker.answer(lines("a"))
  worker.answer(undefined)
  worker.answer(lines("a"))
  expect(worker.asked).toHaveLength(3)
  expect((await Promise.all(all)).map(spelled)).toEqual(["a", undefined, undefined, "a"])
})

test("without a worker, and when it fails, the page colours the code itself", async () => {
  const text = '{ "a": 1 }'
  expect(spelled(await (await queueWith())(text))).toBe(text)
  const refused = await queueWith(() => {
    throw new Error("not here")
  })
  expect(spelled(await refused(text))).toBe(text)
  const worker = new FakeWorker()
  const colour = await queueWith(() => worker)
  const all = [colour(text), colour(text), colour("[2]")]
  worker.dispatchEvent(new Event("error"))
  expect((await Promise.all(all)).map(spelled)).toEqual([text, text, "[2]"])
  expect(worker.ended).toBe(true)
})

test("the worker is let go once there has been nothing to colour for a while, and not before", async () => {
  jest.useFakeTimers()
  const workers: FakeWorker[] = []
  const colour = await queueWith(() => workers[workers.push(new FakeWorker()) - 1]!)
  const ask = async (text: string) => {
    const coloured = colour(text)
    workers.at(-1)!.answer(lines(text))
    expect(spelled(await coloured)).toBe(text)
  }
  await ask("a")
  jest.advanceTimersByTime(20_000)
  await ask("b")
  jest.advanceTimersByTime(20_000)
  const long = colour("c")
  jest.advanceTimersByTime(60_000)
  expect(workers.map(({ ended }) => ended)).toEqual([false])
  workers[0]!.answer(lines("c"))
  await long
  jest.advanceTimersByTime(30_000)
  expect(workers.map(({ ended }) => ended)).toEqual([true])
  await ask("d")
  expect(workers).toHaveLength(2)
})
