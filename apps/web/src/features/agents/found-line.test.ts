import { expect, test } from "bun:test"

import { foundLine } from "./found-line"

test("a line begins shortly before what was found, at a word and not at the end of a sentence", () => {
  expect(foundLine("The build failed because the server had no disk left", ["disk"])).toEqual([
    "…the server had no ",
    "disk",
    " left",
  ])
  expect(foundLine("…，不用专门处理，也不急着重启。 磁盘现在", ["磁盘"])).toEqual(["…也不急着重启。 ", "磁盘", "现在"])
})

test("a line that is short before it, or has nothing of it, stays whole", () => {
  expect(foundLine("(no disk left", ["disk"])).toEqual(["(no ", "disk", " left"])
  expect(foundLine("~/Developer/veynode", ["disk"])).toEqual(["~/Developer/veynode"])
  expect(foundLine("…, disk left", ["disk"])).toEqual(["…", "disk", " left"])
})
