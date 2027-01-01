import { expect, test } from "bun:test"

import {
  childOf,
  freeAmong,
  goesTo,
  isCopy,
  kindOf,
  orderBy,
  orderedBy,
  parentOf,
  recentFolders,
  rowsOf,
  shortened,
  shownOf,
  type Sort,
  topsOf,
  typedOf,
  wayTo,
} from "./where"

test("the way up ends at the root, on every system", () => {
  expect([parentOf("/a/b"), parentOf("/a"), parentOf("/")]).toEqual(["/a", "/", undefined])
  expect([parentOf("C:/a/b"), parentOf("C:/a"), parentOf("C:/")]).toEqual(["C:/a", "C:/", undefined])
  expect([childOf("/", "a"), childOf("C:/", "a"), childOf("/a", "b")]).toEqual(["/a", "C:/a", "/a/b"])
})

test("the way to a folder starts at home where it is in there, and else at the root", () => {
  const names = (path: string) => wayTo(path, "/home/ada", "Ubuntu").map(({ name }) => name)
  expect(names("/home/ada/notes/may")).toEqual(["Ubuntu", "notes", "may"])
  expect(names("/home/ada")).toEqual(["Ubuntu"])
  expect(names("/etc/ssh")).toEqual(["Ubuntu /", "etc", "ssh"])
})

test("nothing goes into itself or to where it is, but to the same place on another computer it does", () => {
  const held = { from: "mac", paths: ["/p/a", "/p/b"] }
  const to = (path: string, on = "mac") => goesTo(held, { on, path })
  expect([to("/p"), to("/p/a"), to("/p/a/x"), to("/p/ab"), to("/q")]).toEqual([false, false, false, true, true])
  expect(to("/p", "ubuntu")).toBe(true)
  // A copy may lie beside the first one, but still not in itself.
  const copies = { ...held, copies: true as const }
  expect(["/p", "/p/a/x"].map((path) => goesTo(copies, { on: "mac", path }))).toEqual([true, false])
})

test("on one disk things move, and to another one they are copied, unless the person says otherwise", () => {
  const disks = ["/Volumes/Stick", "/Volumes/Stick 2", "D:/"]
  const goes = (path: string, to: string, how: { copies?: true; moves?: true } = {}, on = "mac") =>
    isCopy({ from: "mac", paths: ["/p/a", path], ...how }, { on, path: to }, disks) ? "copy" : "move"
  expect([goes("/p/b", "/q"), goes("/p/b", "/Volumes/Stick"), goes("/p/b", "/Volumes")]).toEqual([
    "move",
    "copy",
    "move",
  ])
  const own = isCopy({ from: "mac", paths: ["/Volumes/Stick/a"] }, { on: "mac", path: "/Volumes/Stick/x" }, disks)
  const other = isCopy({ from: "mac", paths: ["/Volumes/Stick 2/a"] }, { on: "mac", path: "/Volumes/Stick" }, disks)
  expect([own, other]).toEqual([false, true])
  expect([goes("/p/b", "D:/x", { moves: true }), goes("/p/b", "/q", { copies: true })]).toEqual(["move", "copy"])
  // Nothing leaves its computer.
  expect(goes("/p/b", "/q", { moves: true }, "ubuntu")).toBe("copy")
})

test("a nested disk takes precedence over its parent in either order", () => {
  const paths = ["/media/drive/sub/a", "/media/drive/sub/b"]
  const held = { from: "here", paths }
  const disks = ["/media/drive", "/media/drive/sub"]
  for (const order of [disks, disks.toReversed()]) {
    expect(isCopy(held, { on: "here", path: "/media/drive/sub/next" }, order)).toBe(false)
    expect(isCopy(held, { on: "here", path: "/media/drive/submarine" }, order)).toBe(true)
  }
})

test("folders are among the files or first in every order, and hidden ones are only there when they are wanted", () => {
  const entries = [
    { name: "old", folder: true as const, bytes: 0, changed: 1 },
    { name: "src", folder: true as const, bytes: 0, changed: 5 },
    { name: ".env", bytes: 9, changed: 9, hidden: true as const },
    { name: "a", bytes: 1, changed: 7 },
    { name: "b", bytes: 5, changed: 2 },
  ]
  const names = (by: Sort, down: boolean, showsHidden = false, foldersFirst = true) =>
    shownOf(entries, { by, down }, { showsHidden, foldersFirst }).map(({ name }) => name)
  expect(names("changed", true)).toEqual(["src", "old", "a", "b"])
  expect(names("changed", false)).toEqual(["old", "src", "b", "a"])
  expect(names("size", true)).toEqual(["old", "src", "b", "a"])
  expect(names("name", false, true)).toEqual(["old", "src", ".env", "a", "b"])
  expect(names("name", true)).toEqual(["src", "old", "b", "a"])
  expect(names("name", false, false, false)).toEqual(["a", "b", "old", "src"])
})

test("kinds with the same numeric order share one name order in both directions", () => {
  const entries = ["z.x2", "c.x02", "a.x2", "b.x02", "g.x3", "f.x3"].map((name) => ({ name, changed: 1, bytes: 0 }))
  const names = (down: boolean) =>
    shownOf(entries, { by: "kind", down }, { foldersFirst: true, showsHidden: false }).map((entry) => entry.name)
  expect(names(false)).toEqual(["a.x2", "b.x02", "c.x02", "z.x2", "f.x3", "g.x3"])
  expect(names(true)).toEqual(["f.x3", "g.x3", "a.x2", "b.x02", "c.x02", "z.x2"])
})

test("an order asked for again is turned round, and a kind is what the name ends with", () => {
  const first = orderBy({ by: "name", down: false }, "size")
  expect([first, orderBy(first, "size")]).toEqual([
    { by: "size", down: true },
    { by: "size", down: false },
  ])
  const kinds = [".env", "a.tar.gz", "Makefile", "v1. final"].map((name) => kindOf({ name }))
  expect(kinds).toEqual(["File", "GZ archive", "File", "File"])
})

test("a folder of several chats is there once, and the home folder is no project", () => {
  const chat = (on: string, cwd: string, updatedAt: number) => ({ on, session: { cwd, updatedAt } })
  const chats = [chat("a", "/p", 1), chat("b", "/p", 5), chat("a", "/home", 9), chat("a", "/q", 3), chat("a", "/p", 7)]
  expect(recentFolders(chats, () => "/home", 2)).toEqual([
    { on: "a", path: "/p" },
    { on: "b", path: "/p" },
  ])
})

test("a new directory listing replaces the old sort and other folders keep their order", () => {
  const sort = orderedBy({ by: "name", down: false }, { showsHidden: false, foldersFirst: true })
  const file = (name: string) => ({ name, bytes: 1, changed: 1 })
  const entries = [file("b"), file("a")]
  const first = sort(entries)
  expect(sort([file("c"), ...entries]).map((entry) => entry.name)).toEqual(["a", "b", "c"])
  expect(sort(entries)).toBe(first)
  expect(entries[0]?.name).toBe("b")
})

test("a folder opened in place has its files under it, and one in a closed folder does not show", () => {
  const file = (name: string) => ({ name, bytes: 1, changed: 1 })
  const folder = (name: string) => ({ ...file(name), folder: true as const })
  const disk: Record<string, ReturnType<typeof file>[]> = {
    "/p": [folder("a"), file("z")],
    "/p/a": [folder("b"), file("c")],
    "/p/x/y": [file("never")],
  }
  const rows = rowsOf("/p", (path) => disk[path])
  expect(rows.map(({ name, depth, isOpen }) => [name, depth ?? 0, isOpen ?? false])).toEqual([
    ["a", 0, true],
    ["a/b", 1, false],
    ["a/c", 1, false],
    ["z", 0, false],
  ])
})

test("what is in a chosen folder goes with it, and not once more by itself", () => {
  expect(topsOf(["a", "a/b", "a/b/c", "ab", "d/e"])).toEqual(["a", "ab", "d/e"])
})

test("a new name is free, and letters find what begins with them or comes next", () => {
  expect(freeAmong(["Untitled Folder", "untitled folder 2"], "untitled folder")).toBe("untitled folder 3")
  expect(typedOf(["z", "src/file02", "file2", "file10"], "e")).toBe("src/file02")
  const names = ["apple", "src/banana", "date"]
  expect(["b", "c", "z"].map((text) => typedOf(names, text))).toEqual(["src/banana", "date", "date"])
})

test("a long name under an icon breaks after a word and loses the middle of its second line, not its ending", () => {
  const fits = (text: string) => text.length <= 14
  expect(shortened("notes.txt", fits)).toEqual(["notes.txt"])
  expect(shortened("A rather long name.txt", fits)).toEqual(["A rather long", "name.txt"])
  expect(shortened("A rather long file name of it.txt", fits)).toEqual(["A rather long", "file na…it.txt"])
  expect(shortened("onewordwithoutanyspaceinit.png", fits)).toEqual(["onewordwithout", "anyspac…it.png"])
})

test("a joining sequence can fit even when a shorter prefix was wider", () => {
  const name = "abc👩‍💻l.txt"
  const fits = (text: string) => [...text.replace("👩‍💻", "x")].length <= 5 && !text.endsWith("👩")
  expect(shortened(name, fits)).toEqual(["abc👩‍💻l", ".txt"])
})

test("the way into a Trash does not say where the system keeps it", () => {
  expect(wayTo("/Users/me/.Trash/old", "/Users/me", "Mac").map(({ name }) => name)).toEqual(["Mac", "Trash", "old"])
})
