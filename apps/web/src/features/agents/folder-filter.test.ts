import { expect, test } from "bun:test"
import type { Folder } from "@veynode/protocol"

import {
  enterAction,
  filterFolders,
  filterRecent,
  highlightPieces,
  instantPathMove,
  isValidFolderName,
  matchFolder,
  parentMove,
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
  expect(instantPathMove("..", "../", sampleFolder, { path: "/Users/unclebill/projects" })).toEqual({
    to: "/Users/unclebill",
  })
  // Never jumps into a stale subfolder while another folder is still opening.
  expect(instantPathMove("docs", "docs/", sampleFolder, { path: "/Users/unclebill/projects" })).toBeUndefined()
})

test("uses the loaded folder after a refused path, a tilde path, or a Windows backslash path settles", () => {
  // Refused /x/nope settled: `opening` is undefined, so navigation stays relative to the shown folder.
  const code: Folder = {
    path: "/Users/mara/code",
    parent: "/Users/mara",
    folders: [{ name: "docs", path: "/Users/mara/code/docs" }],
  }
  expect(pathTarget("..", code, undefined)).toEqual({
    path: "/Users/mara",
    label: "mara",
    detail: "/Users/mara",
    kind: "up",
  })
  expect(instantPathMove("docs", "docs/", code, undefined)).toEqual({ to: "/Users/mara/code/docs" })

  // Opened via ~/work: node answered with /Users/mara/work and `opening` is now undefined.
  const work: Folder = {
    path: "/Users/mara/work",
    parent: "/Users/mara",
    folders: [{ name: "docs", path: "/Users/mara/work/docs" }],
  }
  expect(pathTarget("../../foo", work, undefined)).toEqual({
    path: "/Users/foo",
    label: "foo",
    detail: "/Users/foo",
    kind: "path",
  })
  expect(instantPathMove("docs", "docs/", work, undefined)).toEqual({ to: "/Users/mara/work/docs" })

  // Opened via C:\Users\a: node answered with C:/Users/a and `opening` is now undefined.
  const win: Folder = {
    path: "C:/Users/a",
    parent: "C:/Users",
    folders: [{ name: "docs", path: "C:/Users/a/docs" }],
  }
  expect(instantPathMove("docs", "docs/", win, undefined)).toEqual({ to: "C:/Users/a/docs" })
})

test("handles tilde and home paths carefully while still in flight", () => {
  // While `~/work` is in flight: `..` goes to Home, `sub/dir` and `../other` resolve under `~`,
  // and `../../foo` (stepping above unresolved `~`) is rejected instead of turning into bare `foo`.
  expect(pathTarget("..", sampleFolder, { path: "~/work" })).toEqual({
    path: undefined,
    label: "Home",
    detail: "~",
    kind: "home",
  })
  expect(instantPathMove("..", "../", sampleFolder, { path: "~/work" })).toEqual({ to: undefined })
  expect(parentMove(sampleFolder, { path: "~/work/app" })).toEqual({ to: "~/work" })
  expect(pathTarget("sub/dir", sampleFolder, { path: "~/work" })).toEqual({
    path: "~/work/sub/dir",
    label: "dir",
    detail: "~/work/sub/dir",
    kind: "path",
  })
  expect(pathTarget("../other", sampleFolder, { path: "~/work" })).toEqual({
    path: "~/other",
    label: "other",
    detail: "~/other",
    kind: "path",
  })
  expect(pathTarget("../../foo", sampleFolder, { path: "~/work" })).toBeUndefined()
  expect(instantPathMove("docs", "docs/", sampleFolder, { path: "~/work" })).toBeUndefined()

  // While Home (`path: undefined`) is in flight: parent is unknown, but relative subpaths resolve under `~`.
  expect(pathTarget("..", sampleFolder, { path: undefined })).toBeUndefined()
  expect(instantPathMove("..", "../", sampleFolder, { path: undefined })).toBeUndefined()
  expect(pathTarget("work/app", sampleFolder, { path: undefined })).toEqual({
    path: "~/work/app",
    label: "app",
    detail: "~/work/app",
    kind: "path",
  })
  expect(pathTarget("../other", sampleFolder, { path: undefined })).toBeUndefined()
  expect(instantPathMove("docs", "docs/", sampleFolder, { path: undefined })).toBeUndefined()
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
  expect(pathTarget("other/sub", sampleFolder, { path: "/Users/unclebill" })).toEqual({
    path: "/Users/unclebill/other/sub",
    label: "sub",
    detail: "/Users/unclebill/other/sub",
    kind: "path",
  })
  expect(pathTarget("..", sampleFolder, { path: "C:\\Users\\a" })).toEqual({
    path: "C:/Users",
    label: "Users",
    detail: "C:/Users",
    kind: "up",
  })
  expect(pathTarget("docs", sampleFolder)).toBeUndefined()
})

test("enterAction refuses stale current-folder confirmation or stale subfolder activation while opening", () => {
  // Double-Enter while opening another folder must not confirm the old folder.
  expect(
    enterAction({ active: undefined, hasQuery: false, useDirectly: false, folder: sampleFolder, isOpening: true }),
  ).toBeUndefined()
  expect(
    enterAction({ active: undefined, hasQuery: false, useDirectly: true, folder: sampleFolder, isOpening: true }),
  ).toBeUndefined()
  expect(
    enterAction({
      active: { kind: "folder", path: "/Users/unclebill/projects/alchemy-surge/docs" },
      hasQuery: true,
      useDirectly: false,
      folder: sampleFolder,
      isOpening: true,
    }),
  ).toBeUndefined()
  // Recent selection and explicit path navigation still work while opening.
  expect(
    enterAction({
      active: { kind: "recent", path: "/Users/unclebill/projects/veynode" },
      hasQuery: true,
      useDirectly: false,
      folder: sampleFolder,
      isOpening: true,
    }),
  ).toEqual({ kind: "choose", path: "/Users/unclebill/projects/veynode" })
  // Once opened, empty Enter confirms the loaded folder and Cmd/Ctrl+Enter picks the active subfolder directly.
  expect(
    enterAction({ active: undefined, hasQuery: false, useDirectly: false, folder: sampleFolder, isOpening: false }),
  ).toEqual({ kind: "choose", path: sampleFolder.path })
  expect(
    enterAction({
      active: { kind: "folder", path: "/Users/unclebill/projects/alchemy-surge/docs" },
      hasQuery: true,
      useDirectly: true,
      folder: sampleFolder,
      isOpening: false,
    }),
  ).toEqual({ kind: "choose", path: "/Users/unclebill/projects/alchemy-surge/docs" })
})

test("isValidFolderName rejects separators and dot names", () => {
  expect(isValidFolderName("new-app")).toBe(true)
  expect(isValidFolderName("  ")).toBe(false)
  expect(isValidFolderName(".")).toBe(false)
  expect(isValidFolderName("..")).toBe(false)
  expect(isValidFolderName("a/b")).toBe(false)
  expect(isValidFolderName("a\\b")).toBe(false)
})

test("a name that is there as it was typed goes before one that only reads the same", () => {
  const folders = ["src", "Src"].map((name) => ({ name, path: `/work/${name}` }))
  const linux: Folder = { ...sampleFolder, path: "/work", folders }
  expect(instantPathMove("Src", "Src/", linux)).toEqual({ to: "/work/Src" })
  expect(instantPathMove("SRC", "SRC/", linux)).toEqual({ to: "/work/src" })
})

test("a path on a share of Windows stays there", () => {
  const share: Folder = { ...sampleFolder, path: "//server/share" }
  expect(pathTarget("a/b", share)?.path).toBe("//server/share/a/b")
})

test("successive filters keep offsets in the original name and follow a rename", () => {
  const folder = { name: "🎨Café-Tools", path: "/work/tools" }
  expect(filterFolders([folder], "cafe tools")[0]?.ranges).toEqual([
    [2, 6],
    [7, 12],
  ])
  expect(filterFolders([folder], "é")[0]?.ranges).toEqual([[5, 6]])
  folder.name = "NewProject"
  expect(filterFolders([folder], "cafe")).toEqual([])
  expect(filterFolders([folder], "np")[0]?.ranges).toEqual([
    [0, 1],
    [3, 4],
  ])
})
