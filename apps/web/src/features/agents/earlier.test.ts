import { expect, test } from "bun:test"

import { foldersIn } from "./earlier"

const foldersOf = (...paths: string[]) => foldersIn(paths.map((cwd) => ({ cwd })))

test("each folder that somebody works in is there once, the last used first", () => {
  expect(foldersOf("/Users/ada/shop", "/Users/ada/notes", "/Users/ada/shop", "C:\\Users\\ada\\shop")).toEqual([
    "/Users/ada/shop",
    "/Users/ada/notes",
    "C:\\Users\\ada\\shop",
  ])
})

test("home folders, temporary ones and those that programs keep are none to work in", () => {
  const none = [
    "/",
    "/Users/ada",
    "/home/ada/",
    "/root",
    "C:\\Users\\ada",
    "D:\\",
    "C:/Users/ada",
    "D:/",
    "/private/tmp/x",
    "/tmp",
  ]
  const kept = ["/var/folders/ab/T/x", "C:\\Users\\ada\\AppData\\Local\\Temp\\x", "/Users/ada/.veynode/folders/1"]
  expect(foldersOf(...none, ...kept)).toEqual([])
})
