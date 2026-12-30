import { expect, test } from "bun:test"

import type { GitFile } from "../use-git"
import { marksAt } from "./marks"

const files: GitFile[] = [
  { path: "apps/web/a.ts", kind: "changed" },
  { path: "docs/b.md", kind: "new" },
]
const git = (folder: string) => ({ folder, uncommitted: { files, total: 2, added: 0, deleted: 0 } })

test("files have their marks in all of the repository, also above the folder of the chat", () => {
  const marks = {
    "/code/shop/apps": "inside",
    "/code/shop/apps/web": "inside",
    "/code/shop/apps/web/a.ts": "changed",
    "/code/shop/docs": "inside",
    "/code/shop/docs/b.md": "new",
  }
  expect(Object.fromEntries(marksAt(git(""), "/code/shop"))).toEqual(marks as never)
  expect(Object.fromEntries(marksAt(git("apps/web/"), "/code/shop/apps/web"))).toEqual(marks as never)
})

test("a folder that is a link into the repository has only the marks of what is in it", () => {
  expect(Object.fromEntries(marksAt(git("apps/web/"), "/home/link"))).toEqual({ "/home/link/a.ts": "changed" })
})
