import type { ProjectCompared, ProjectState } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { newestFor, type Seen, standingOf } from "./project-state"

const state = (more: Partial<ProjectState> = {}): ProjectState => ({
  ...{ head: "a", commits: ["a"], committedAt: 1, branch: "main", changes: 0, tree: "clean" },
  ...more,
})
const changed = (tree: string | undefined, more: Partial<ProjectState> = {}) => state({ changes: 3, tree, ...more })
const even: ProjectCompared = { ahead: 0, behind: 0 }
const isOf = (...asked: Parameters<typeof standingOf>) => standingOf(...asked).is

test("changes or commits that are not here are newer, and the other way round there is nothing new", () => {
  expect(isOf(state(), changed("x"), even, even)).toBe("newer")
  expect(isOf(changed("x"), state(), even, even)).toBe("older")
  // Only the one that has the commits can count them.
  expect(standingOf(state(), state({ tree: "b" }), { ahead: 0 }, { ahead: 2, behind: 0 })).toEqual({
    ...{ is: "newer", ahead: 2, behind: 0 },
  })
  expect(isOf(state({ tree: "b" }), state(), { ahead: 2, behind: 0 }, { ahead: 0 })).toBe("older")
  expect(isOf(state(), state({ branch: "", tree: "b" }), {}, { ahead: 1, behind: 0 })).toBe("newer")
})

test("when each has something of its own none is newer", () => {
  expect(isOf(changed("x"), changed("y"), even, even)).toBe("both")
  expect(isOf(state({ tree: "b" }), state({ tree: "c" }), { ahead: 1 }, { ahead: 2 })).toBe("both")
  expect(isOf(changed("x"), state({ tree: "b" }), { ahead: 0 }, { ahead: 2, behind: 0 })).toBe("both")
})

test("the same files are the same, whatever is committed of them and on which branch", () => {
  expect(isOf(changed("x"), changed("x", { branch: "fix" }), even, even)).toBe("same")
  expect(isOf(changed("x"), state({ tree: "x", head: "b" }), { ahead: 0 }, { ahead: 1, behind: 0 })).toBe("same")
})

test("what a chat left behind when it moved is not newer, and who goes on with it is", () => {
  // It moved to another folder here, or has gone on since.
  expect(isOf(state(), changed("left"), { ...even, had: "computer" }, even)).toBe("older")
  expect(isOf(changed("since"), changed("left"), { ...even, had: "folder" }, even)).toBe("older")
  expect(isOf(changed("left"), changed("since"), even, { ...even, had: "folder" })).toBe("newer")
  // It is in another folder there, and not in this one.
  expect(isOf(changed("left"), changed("other"), even, { ...even, had: "computer" })).toBe("both")
  // There all was taken back since.
  expect(isOf(changed("left"), state(), even, { ...even, had: "folder" })).toBe("older")
})

test("a branch that is here too, and is only not the one that is worked on, is not newer", () => {
  const ahead = [
    { ahead: 0, behind: 5, onBranch: true },
    { ahead: 5, behind: 0 },
  ] as const
  expect(isOf(state({ branch: "old" }), state({ tree: "b" }), ...ahead)).toBe("older")
  expect(isOf(state({ branch: "old" }), changed("x"), ...ahead)).toBe("newer")
  // The same branch, only longer there.
  expect(isOf(state(), state({ tree: "b" }), ...ahead)).toBe("newer")
})

test("in doubt nothing is newer", () => {
  expect(isOf(state(), changed("x"), {}, {})).toBe("unknown")
  expect(isOf(state({ tree: undefined }), state({ tree: undefined }), {}, { ahead: 1 })).toBe("unknown")
  // Too much has changed there to look into it.
  expect(isOf(state(), changed(undefined), even, even)).toBe("unknown")
})

test("of several it is the one that has all of it, and else none of them", () => {
  const seen = (one: ProjectState, to: Record<string, ProjectCompared>): Seen => ({ state: one, to })
  const line = {
    mini: seen(state(), { mac: { ahead: 0 }, air: { ahead: 0 } }),
    mac: seen(state({ tree: "b" }), { mini: { ahead: 1, behind: 0 }, air: { ahead: 0 } }),
    air: seen(state({ tree: "c" }), { mini: { ahead: 2, behind: 0 }, mac: { ahead: 1, behind: 0 } }),
  }
  expect(newestFor(line, "mini")).toEqual(["air"])
  expect(newestFor(line, "mac")).toEqual(["air"])
  expect(newestFor(line, "air")).toEqual([])
  const apart = {
    ...line,
    mac: seen(state({ tree: "b" }), { mini: { ahead: 1, behind: 0 }, air: { ahead: 1 } }),
    air: seen(state({ tree: "c" }), { mini: { ahead: 2, behind: 0 }, mac: { ahead: 2 } }),
  }
  expect(newestFor(apart, "mini")).toEqual(["mac", "air"])
  // Of two that are the same, the one with a chat to go on with.
  const twice = {
    ...line,
    mac: seen(state({ tree: "c" }), { mini: { ahead: 1, behind: 0 }, air: even }),
    air: seen(state({ tree: "c", chat: "one" }), { mini: { ahead: 1, behind: 0 }, mac: even }),
  }
  expect(newestFor(twice, "mini")).toEqual(["air"])
})
