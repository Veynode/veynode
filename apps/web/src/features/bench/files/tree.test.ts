import { expect, test } from "bun:test"

import { marksOf, rowsOf, seenFolders } from "./tree"

const listing = {
  version: "1",
  folders: [
    {
      path: "",
      entries: [{ name: "dist", folder: true, ignored: true }, { name: "src", folder: true }, { name: "a" }],
    },
    { path: "dist", entries: [{ name: "out.js" }] },
    { path: "src", entries: [] },
  ],
} as const
const drawn = (open: string[], settled = true) =>
  rowsOf(
    { ...listing, folders: listing.folders.map((one) => ({ ...one, entries: [...one.entries] })) },
    new Set(open),
    new Map(),
    settled,
  ).map(({ id, depth, ignored, note }) => `${"-".repeat(depth)}${note ?? id}${ignored ? " ignored" : ""}`)

test("an open folder is followed by what is in it, or by why there is nothing", () => {
  expect(drawn([])).toEqual(["dist ignored", "src", "a"])
  expect(drawn(["dist", "src"])).toEqual(["dist ignored", "-dist/out.js ignored", "src", "-Empty", "a"])
})

test("a folder that is not listed is still on its way, or cannot be opened", () => {
  const listed = { version: "1", folders: [{ path: "", entries: [{ name: "src", folder: true as const }] }] }
  expect(rowsOf(listed, new Set(["src"]), new Map(), false)).toHaveLength(1)
  expect(rowsOf(listed, new Set(["src"]), new Map(), true)[1]?.note).toBe("This folder cannot be opened")
})

test("only open folders that can be seen are asked for", () => {
  expect(seenFolders(new Set(["a/b", "a", "c/d", "e"]))).toEqual(["", "a", "a/b", "e"])
})

test("Git's marks are for the chat's folder, and reach the folders around a file", () => {
  const files = [
    { path: "web/src/a.ts", kind: "changed" },
    { path: "web/old/b.ts", kind: "deleted" },
    { path: "website/c.ts", kind: "new" },
  ] as const
  expect([...marksOf(files, "web/")]).toEqual([
    ["src/a.ts", "changed"],
    ["src", "inside"],
    ["old", "inside"],
  ])
  expect(marksOf(files, "").get("website/c.ts")).toBe("new")
})

test("a collapsed ancestor keeps all its open descendants out of the request", () => {
  const open = new Set(["a/b/c/d", "a/b/c", "a", "apart/x", "apart"])
  expect(seenFolders(open)).toEqual(["", "a", "apart", "apart/x"])
  open.add("a/b")
  expect(seenFolders(open)).toEqual(["", "a", "a/b", "a/b/c", "a/b/c/d", "apart", "apart/x"])
})

test("neighboring files keep their own marks and share their folders, including deleted files", () => {
  const marks = marksOf(
    [
      { path: "a/b/gone", kind: "deleted" },
      { path: "a/b/new", kind: "new" },
      { path: "a/b/edit", kind: "changed" },
      { path: "a/c/gone", kind: "deleted" },
    ],
    "",
  )
  expect([...marks]).toEqual([
    ["a", "inside"],
    ["a/b", "inside"],
    ["a/b/new", "new"],
    ["a/b/edit", "changed"],
    ["a/c", "inside"],
  ])
})
