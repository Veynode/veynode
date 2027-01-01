import { afterEach, expect, test } from "bun:test"
import { type Attachment, attachSelection, nothingUnsent } from "@veynode/chat/log"

import { unsent, windowIn } from "./unsent"

const file = { name: "a.txt", size: 1, content: { type: "file" as const, name: "a.txt", data: "YQ==" } }

afterEach(() => {
  unsent.drop("a")
  unsent.drop("b")
})

test("each chat keeps its own words and files", () => {
  unsent.change("a", (now) => ({ ...now, text: "for a" }))
  unsent.change("b", (now) => ({ ...now, attached: [file] }))
  expect(unsent.of("a")).toEqual({ ...nothingUnsent, text: "for a" })
  expect(unsent.of("b")).toEqual({ ...nothingUnsent, attached: [file] })
  unsent.drop("a")
  expect(unsent.of("a")).toBe(nothingUnsent)
  expect(unsent.of("b").attached).toEqual([file])
})

test("a change sees what is there now", () => {
  unsent.change("a", (now) => ({ ...now, text: "new words" }))
  // A message that did not arrive comes back only where nothing was written since.
  unsent.change("a", (now) => ({ ...now, text: now.text || "old words" }))
  expect(unsent.of("a").text).toBe("new words")
  unsent.add("a", "more")
  expect(unsent.of("a").text).toBe("new words\nmore")
})

test("it is told what the app adds, once, and from where", async () => {
  const told: unknown[] = []
  const unlisten = unsent.onAdded((chat, { name }, from) => told.push([chat, name, from]) === 0)
  unsent.addFile("a", "/x/b.txt")
  // It is there already.
  unsent.addFile("a", "/x/b.txt")
  await unsent.addMade("a", new File(["c"], "c.txt"), { x: 1, y: 2 })
  // The first prompt is on its way: nothing goes along with it any more.
  unsent.change("b", (now) => ({ ...now, starting: true }))
  unsent.addFile("b", "/x/b.txt")
  unlisten()
  expect(told).toEqual([
    ["a", "b.txt", undefined],
    ["a", "c.txt", { x: 1, y: 2 }],
  ])
})

test("one drop updates a draft once and announces each new file or selection in order", () => {
  unsent.addFile("a", "/old")
  const selection = { path: "/x", text: "excerpt" }
  const told: Attachment[] = []
  let changes = 0
  const stop = unsent.follow(() => changes++)
  const unlisten = unsent.onAdded((_, one) => {
    told.push(one)
    return false
  })
  try {
    unsent.addFiles("a", ["/old", "/x", selection, "/x", selection, "/y"])
    unsent.addFiles("a", ["/x", "/old"])
    const attached = unsent.of("a").attached
    expect(changes).toBe(1)
    expect(attached.map(({ content }) => (content.type === "path" ? content.path : content.type))).toEqual([
      "/old",
      "/x",
      "text",
      "text",
      "/y",
    ])
    expect(told).toEqual(attached.slice(1))
  } finally {
    stop()
    unlisten()
  }
})

test("a window goes to another chat, with its words when they come only then", async () => {
  const [bare, whole] = ["", "What it says"].map((text) => attachSelection({ app: "Notes", text }))
  unsent.addAll("a", [file, bare!])
  const words = Promise.withResolvers<Attachment[]>()
  const coming = unsent.addComing("a", "Notes", words.promise, { to: bare! })
  unsent.move("a", "b", windowIn(unsent.of("a"))!)
  words.resolve([whole!])
  await coming
  expect(unsent.of("a")).toEqual({ ...nothingUnsent, attached: [file] })
  expect(unsent.of("b")).toEqual({ ...nothingUnsent, attached: [whole!] })
})
