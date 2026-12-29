import { expect, test } from "bun:test"

import { beginWith, choose, folderThere, type Folders, found, goTo, missing, notFound } from "./project"

const cwdIn = (folders: Folders) => folderThere(folders)?.cwd
const begun = beginWith("mac", "/mac/shop")
/** Another computer is chosen, and says where the project is there. */
const foundOn = (now: Folders, on: string, cwd: string) => {
  const asked = goTo(now, on)
  expect(folderThere(asked)).toBeUndefined()
  return found(asked, asked, cwd)
}
/** It does not have it. */
const missingOn = (now: Folders, on: string, last: string) => {
  const asked = goTo(now, on)
  expect(folderThere(asked)).toBeUndefined()
  return notFound(asked, asked, last)
}

test("who changes nothing by hand has the very same folder again on each computer, and nobody is asked twice", () => {
  const mini = foundOn(begun, "mini", "/mini/code/shop")
  const back = goTo(mini, "mac")
  expect(cwdIn(back)).toBe("/mac/shop")
  expect(cwdIn(goTo(back, "mini"))).toBe("/mini/code/shop")
  // To choose what is chosen is no change.
  expect(cwdIn(goTo(choose(mini, "/mini/code/shop"), "mac"))).toBe("/mac/shop")
})

test("what is chosen by hand on the second computer goes along to the first", () => {
  const chosen = choose(foundOn(begun, "mini", "/mini/shop"), "/mini/notes")
  expect(goTo(chosen, "mac").project).toEqual({ on: "mini", cwd: "/mini/notes" })
  const back = foundOn(chosen, "mac", "/mac/notes")
  expect(cwdIn(back)).toBe("/mac/notes")
  expect(cwdIn(goTo(back, "mini"))).toBe("/mini/notes")
})

test("where that is missing it is the folder one had there on this page, and the project stays", () => {
  const chosen = choose(foundOn(begun, "mini", "/mini/shop"), "/mini/notes")
  const back = missingOn(chosen, "mac", "/mac/last")
  expect(cwdIn(back)).toBe("/mac/shop")
  expect(cwdIn(goTo(back, "mini"))).toBe("/mini/notes")
  expect(cwdIn(foundOn(back, "linux", "/linux/notes"))).toBe("/linux/notes")
})

test("a computer in between that does not have the project does not lose it", () => {
  const without = missingOn(begun, "linux", "/linux/blog")
  expect(cwdIn(without)).toBe("/linux/blog")
  const mini = foundOn(without, "mini", "/mini/shop")
  expect(mini.project).toEqual({ on: "mac", cwd: "/mac/shop" })
  // Unless its folder is chosen by hand, also when that is the one that stands there.
  expect(goTo(choose(without, "/linux/blog"), "mini").project).toEqual({ on: "linux", cwd: "/linux/blog" })
  // Nor does one that was left before it had answered.
  expect(goTo(goTo(begun, "linux"), "mini").project).toBe(begun.project)
})

test("an answer that comes late changes nothing", () => {
  const asked = goTo(begun, "mini")
  const byHand = choose(asked, "/mini/notes")
  const back = goTo(asked, "mac")
  // For the project from before, not for the one that is asked for now.
  const other = goTo(choose(back, "/mac/site"), "mini")
  for (const now of [byHand, goTo(asked, "linux"), back, other]) {
    expect(found(now, asked, "/mini/shop")).toBe(now)
    expect(notFound(now, asked, "/mini/last")).toBe(now)
  }
})

test("that a Veynode is too old to bring it is said until another folder is chosen", () => {
  const asked = goTo(begun, "mini")
  const old = notFound(asked, asked, "/mini/last", true)
  expect(folderThere(old)).toMatchObject({ cwd: "/mini/last", isTooOld: true })
  expect(folderThere(choose(old, "/mini/last"))?.isTooOld).toBeUndefined()
})

test("no folder is no folder on every computer, both ways", () => {
  const none = choose(foundOn(begun, "mini", "/mini/shop"), undefined)
  expect(folderThere(goTo(none, "mac"))).toMatchObject({ cwd: undefined })
  expect(folderThere(goTo(goTo(none, "mac"), "mini"))).toMatchObject({ cwd: undefined })
})

test("one that can be brought is still the project there, and is looked for again when the person comes back", () => {
  const asked = goTo(begun, "mini")
  const without = missing(asked, asked)
  expect(folderThere(without)).toMatchObject({ cwd: undefined, isMissing: true })
  expect(without.project).toBe(begun.project)
  expect(folderThere(goTo(goTo(without, "mac"), "mini"))).toBeUndefined()
  // An answer to what was asked before that changes nothing.
  expect(cwdIn(missing(choose(asked, "/mini/notes"), asked))).toBe("/mini/notes")
  // To want no folder is a choice, though there is none.
  expect(choose(without, undefined).project).toEqual({ on: "mini", cwd: undefined })
})
