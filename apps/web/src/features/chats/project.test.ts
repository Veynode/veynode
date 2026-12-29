import { expect, test } from "bun:test"

import { beginWith, choose, folderThere, type Folders, found, goTo } from "./project"

const cwdIn = (folders: Folders) => folderThere(folders)?.cwd
const begun = beginWith("mac", "/mac/shop")

test("another computer is asked for the project, and the first one has its folder again", () => {
  const asked = goTo(begun, "mini")
  expect(folderThere(asked)).toBeUndefined()
  const there = found(asked, asked, { cwd: "/mini/code/shop" })
  expect(cwdIn(there)).toBe("/mini/code/shop")
  expect(cwdIn(goTo(there, "mac"))).toBe("/mac/shop")
  // Known by now, so nobody is asked again.
  expect(cwdIn(goTo(goTo(there, "mac"), "mini"))).toBe("/mini/code/shop")
})

test("an answer that comes late changes nothing", () => {
  const asked = goTo(begun, "mini")
  const late = { cwd: "/mini/shop" }
  const byHand = choose(asked, "/mini/notes")
  expect(found(byHand, asked, late)).toBe(byHand)
  const elsewhere = goTo(asked, "linux")
  expect(found(elsewhere, asked, late)).toBe(elsewhere)
  const back = goTo(asked, "mac")
  expect(found(back, asked, late)).toBe(back)
  // It is for the project from before, not for the one that is asked for now.
  const other = goTo(choose(back, "/mac/site"), "mini")
  expect(found(other, asked, late)).toBe(other)
})

test("a computer without the project does not make its last folder the project", () => {
  const asked = goTo(begun, "mini")
  const without = found(asked, asked, { cwd: "/mini/notes", other: true })
  const next = goTo(without, "linux")
  expect(folderThere(next)).toBeUndefined()
  expect(next.project).toEqual({ on: "mac", cwd: "/mac/shop" })
  // Nor does one that was left before it had answered.
  expect(goTo(asked, "linux").project).toBe(begun.project)
})

test("what was chosen by hand stays on its computer, and is the project from then on", () => {
  const mini = goTo(begun, "mini")
  const chosen = choose(found(mini, mini, { cwd: "/mini/shop" }), "/mini/notes")
  expect(goTo(chosen, "linux").project).toEqual({ on: "mini", cwd: "/mini/notes" })
  const back = goTo(chosen, "mac")
  expect(cwdIn(back)).toBe("/mac/shop")
  expect(cwdIn(goTo(back, "mini"))).toBe("/mini/notes")
})

test("what was found for one project is asked anew for another", () => {
  const mini = goTo(begun, "mini")
  const back = goTo(found(mini, mini, { cwd: "/mini/shop" }), "mac")
  expect(folderThere(goTo(choose(back, "/mac/site"), "mini"))).toBeUndefined()
})

test("no folder is no folder on every computer", () => {
  expect(folderThere(goTo(choose(begun, undefined), "mini"))).toMatchObject({ cwd: undefined })
})
