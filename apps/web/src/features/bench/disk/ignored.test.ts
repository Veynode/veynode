import { expect, test } from "bun:test"

import { foldersIn, ignoredIn } from "./ignored"

test("only folders of the project are asked for, each once and from there on", () => {
  const seen = ["/code", "/code/shop", "/code/shop/src", "/code/shop-old", "/code/shop/src"]
  expect(foldersIn("/code/shop", seen)).toEqual(["", "src"])
})

test("what Git ignores is known by its whole path", () => {
  const listing = {
    version: "1",
    folders: [
      { path: "", entries: [{ name: "dist", ignored: true as const }, { name: "src" }] },
      { path: "src/lib", entries: [{ name: "made.ts", ignored: true as const }] },
    ],
  }
  expect([...ignoredIn("/code/shop", listing)]).toEqual(["/code/shop/dist", "/code/shop/src/lib/made.ts"])
})
