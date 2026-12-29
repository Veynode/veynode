import { expect, test } from "bun:test"

import { bagOf, topsOf } from "./outside"

const fileOf = (name: string) => ({
  name,
  isFile: true,
  file: (done: (file: File) => void) => done(new File([name], name, { lastModified: 5 })),
})
/** As in a browser: a hundred at once, and none only at the end. */
const folderOf = (name: string, inside: { name: string }[]) => ({
  name,
  isFile: false,
  createReader: () => {
    let at = 0
    return { readEntries: (done: (some: unknown[]) => void) => done(inside.slice(at, (at += 100))) }
  },
})
const droppedOf = (entries: object[]) =>
  ({
    items: entries.map((entry) => ({ kind: "file", webkitGetAsEntry: () => entry, getAsFile: () => null })),
  }) as unknown as DataTransfer

test("a dropped folder comes with all that is in it, also with more than a browser gives at once", async () => {
  const many = Array.from({ length: 250 }, (_, i) => fileOf(`${i}.txt`))
  const bag = await bagOf(droppedOf([folderOf("app", [folderOf("in", many), folderOf("empty", [])]), fileOf("b.txt")]))
  expect(topsOf(bag)).toEqual(["app", "b.txt"])
  expect(bag.files.size).toBe(251)
  expect(bag.items.slice(0, 3)).toMatchObject([
    { path: "app", folder: true },
    { path: "app/in", folder: true },
    { path: "app/in/0.txt", bytes: 5, changed: 5 },
  ])
  expect(bag.items.at(-2)).toMatchObject({ path: "app/empty", folder: true })
})
