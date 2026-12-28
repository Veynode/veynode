import { expect, test } from "bun:test"
import type { Folder } from "@veynode/protocol"

import {
  filterFolders,
  filterRecent,
  highlightPieces,
  instantPathMove,
  isValidFolderName,
  matchFolder,
  pathTarget,
} from "./folder-filter"

const sampleFolder: Folder = {
  path: "/Users/unclebill/projects/alchemy-surge",
  parent: "/Users/unclebill/projects",
  folders: [
    { name: "0bec5ec956", path: "/Users/unclebill/projects/alchemy-surge/0bec5ec956" },
    { name: "assets", path: "/Users/unclebill/projects/alchemy-surge/assets" },
    { name: "docs", path: "/Users/unclebill/projects/alchemy-surge/docs" },
    { name: "docs-site", path: "/Users/unclebill/projects/alchemy-surge/docs-site" },
    { name: "my-docs", path: "/Users/unclebill/projects/alchemy-surge/my-docs" },
    { name: "node_modules", path: "/Users/unclebill/projects/alchemy-surge/node_modules" },
    { name: "openDataContext", path: "/Users/unclebill/projects/alchemy-surge/openDataContext" },
    { name: "reports", path: "/Users/unclebill/projects/alchemy-surge/reports" },
    { name: "undocumented", path: "/Users/unclebill/projects/alchemy-surge/undocumented" },
  ],
}

test("ranks exact, prefix, word boundary, substring, and initials matches in order", () => {
  const names = filterFolders(sampleFolder.folders, "docs").map((one) => one.name)
  expect(names).toEqual(["docs", "docs-site", "my-docs"])

  const docNames = filterFolders(sampleFolder.folders, "doc").map((one) => one.name)
  expect(docNames).toEqual(["docs", "docs-site", "my-docs", "undocumented"])
})

test("matches camelCase and separator word boundaries and highlights matched ranges", () => {
  const data = matchFolder("openDataContext", "data")
  expect(data).toEqual({ rank: 2, ranges: [[4, 8]] })
  expect(highlightPieces("openDataContext", data!.ranges)).toEqual([
    { text: "open", hit: false },
    { text: "Data", hit: true },
    { text: "Context", hit: false },
  ])

  const multi = matchFolder("docs-site", "site doc")
  expect(multi?.rank).toBe(2)
  expect(highlightPieces("docs-site", multi!.ranges)).toEqual([
    { text: "doc", hit: true },
    { text: "s-", hit: false },
    { text: "site", hit: true },
  ])
})

test("matches multi-segment initials without false positives on single-word folders", () => {
  const odc = matchFolder("openDataContext", "odc")
  expect(odc).toEqual({
    rank: 4,
    ranges: [
      [0, 1],
      [4, 5],
      [8, 9],
    ],
  })
  expect(matchFolder("node_modules", "nm")?.rank).toBe(4)
  expect(matchFolder("docs-site", "ds")?.rank).toBe(4)
  expect(matchFolder("dist", "ds")).toBeUndefined()
})

test("ignores case and diacritics when matching folders", () => {
  const folders = [
    { name: "Café", path: "/tmp/Café" },
    { name: "中文项目", path: "/tmp/中文项目" },
  ]
  expect(filterFolders(folders, "cafe").map((one) => one.name)).toEqual(["Café"])
  expect(filterFolders(folders, "中文").map((one) => one.name)).toEqual(["中文项目"])
})

test("filters recent folders by name, falling back to parent path only for multi-word queries", () => {
  const recent = [
    "/Users/unclebill/projects/alchemy-surge",
    "/Users/unclebill/github/veynode/veynode",
    "/Users/unclebill/work/web",
  ]
  // Single-word ancestor names must not falsely match recent folders.
  expect(filterRecent(recent, "unclebill")).toEqual([])
  expect(filterRecent(recent, "projects")).toEqual([])
  expect(filterRecent(recent, "veyn").map((one) => one.name)).toEqual(["veynode"])
  expect(filterRecent(recent, "work web")).toEqual([
    {
      path: "/Users/unclebill/work/web",
      name: "web",
      ranges: [],
      detail: "~/work/web",
    },
  ])
})

test("instantPathMove jumps on typed trailing slash for .., ~, and exact subfolder names only", () => {
  expect(instantPathMove("..", "../", sampleFolder)).toEqual({ to: "/Users/unclebill/projects" })
  expect(instantPathMove("~", "~/", sampleFolder)).toEqual({ to: undefined })
  expect(instantPathMove("docs", "docs/", sampleFolder)).toEqual({
    to: "/Users/unclebill/projects/alchemy-surge/docs",
  })
  // Non-exact prefix does not jump automatically.
  expect(instantPathMove("doc", "doc/", sampleFolder)).toBeUndefined()
  // Pasted paths or deletions do not trigger instant jump.
  expect(instantPathMove("", "docs/", sampleFolder)).toBeUndefined()
  expect(instantPathMove("docs/a", "docs/", sampleFolder)).toBeUndefined()
  // Rapid consecutive ../ steps use the in-flight requested path rather than the stale loaded folder.
  expect(instantPathMove("..", "../", sampleFolder, "/Users/unclebill/projects")).toEqual({
    to: "/Users/unclebill",
  })
  expect(pathTarget("other/sub", sampleFolder, "/Users/unclebill")).toEqual({
    path: "/Users/unclebill/other/sub",
    label: "sub",
    detail: "/Users/unclebill/other/sub",
    kind: "path",
  })
})

test("pathTarget resolves absolute, tilde, parent, and relative paths on POSIX and Windows", () => {
  expect(pathTarget("..", sampleFolder)).toEqual({
    path: "/Users/unclebill/projects",
    label: "projects",
    detail: "/Users/unclebill/projects",
    kind: "up",
  })
  expect(pathTarget("~", sampleFolder)).toEqual({
    path: undefined,
    label: "Home",
    detail: "~",
    kind: "home",
  })
  expect(pathTarget("~/github/veynode/", sampleFolder)).toEqual({
    path: "~/github/veynode",
    label: "veynode",
    detail: "~/github/veynode",
    kind: "path",
  })
  expect(pathTarget("/Users/unclebill/github/veynode/", sampleFolder)).toEqual({
    path: "/Users/unclebill/github/veynode",
    label: "veynode",
    detail: "/Users/unclebill/github/veynode",
    kind: "path",
  })
  expect(pathTarget("/", sampleFolder)).toEqual({
    path: "/",
    label: "/",
    detail: "/",
    kind: "path",
  })
  expect(pathTarget("docs/api", sampleFolder)).toEqual({
    path: "/Users/unclebill/projects/alchemy-surge/docs/api",
    label: "api",
    detail: "/Users/unclebill/projects/alchemy-surge/docs/api",
    kind: "path",
  })
  expect(pathTarget("../other-repo", sampleFolder)).toEqual({
    path: "/Users/unclebill/projects/other-repo",
    label: "other-repo",
    detail: "/Users/unclebill/projects/other-repo",
    kind: "path",
  })
  expect(pathTarget("C:\\Users\\bill\\", sampleFolder)).toEqual({
    path: "C:\\Users\\bill",
    label: "bill",
    detail: "C:\\Users\\bill",
    kind: "path",
  })
  expect(pathTarget("docs", sampleFolder)).toBeUndefined()
})

test("isValidFolderName rejects separators and dot names", () => {
  expect(isValidFolderName("new-app")).toBe(true)
  expect(isValidFolderName("  ")).toBe(false)
  expect(isValidFolderName(".")).toBe(false)
  expect(isValidFolderName("..")).toBe(false)
  expect(isValidFolderName("a/b")).toBe(false)
  expect(isValidFolderName("a\\b")).toBe(false)
})
