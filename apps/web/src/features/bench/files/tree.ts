import type { FileListing } from "@veynode/protocol"

import type { GitFile } from "../use-git"

/** How a file is against the last commit. `inside`: a folder with such files. */
export type Mark = "new" | "changed" | "conflict" | "inside"

/** What Git says of the files in `folder`, which is where the paths of the tree start. */
export function marksOf(files: readonly GitFile[], folder: string): ReadonlyMap<string, Mark> {
  const marks = new Map<string, Mark>()
  let previous = ""
  for (const { path, kind } of files) {
    if (!path.startsWith(folder)) continue
    const here = path.slice(folder.length)
    // A deleted one is in no list, but the folder it was in is.
    if (kind !== "deleted") marks.set(here, kind)
    // Consecutive files in the same folder have already marked all the same parents.
    const parent = here.slice(0, here.lastIndexOf("/") + 1)
    if (parent === previous) continue
    previous = parent
    for (let slash = here.indexOf("/"); slash !== -1; slash = here.indexOf("/", slash + 1))
      marks.set(here.slice(0, slash), "inside")
  }
  return marks
}

/** The folders to ask for: the first, and the open ones that can be seen. */
export function seenFolders(open: ReadonlySet<string>): string[] {
  // A parent sorts before its children. It is visible only if its own parents were open too.
  const visible = new Set<string>()
  for (const path of [...open].sort()) {
    const slash = path.lastIndexOf("/")
    if (slash < 0 || visible.has(path.slice(0, slash))) visible.add(path)
  }
  return ["", ...visible]
}

export type TreeRow = {
  /** Its path. */
  id: string
  name: string
  depth: number
  folder: boolean
  open: boolean
  ignored: boolean
  mark: Mark | undefined
  /** In place of what an open folder has. */
  note: string | undefined
}

/** The tree as it is drawn, row by row. `settled`: the listing is the answer for these open folders. */
export function rowsOf(
  { folders }: FileListing,
  open: ReadonlySet<string>,
  marks: ReadonlyMap<string, Mark>,
  settled: boolean,
): TreeRow[] {
  const listed = new Map(folders.map(({ path, entries }) => [path, entries]))
  const rows: TreeRow[] = []
  const inside = (folder: string, depth: number, ignored: boolean): void => {
    const entries = listed.get(folder)
    if (!entries?.length) {
      if (!entries && !settled) return
      const note = entries ? "Empty" : "This folder cannot be opened"
      rows.push({
        id: `${folder}/`,
        name: "",
        depth,
        folder: false,
        open: false,
        ignored: false,
        mark: undefined,
        note,
      })
      return
    }
    for (const entry of entries) {
      const id = folder ? `${folder}/${entry.name}` : entry.name
      const row: TreeRow = {
        id,
        name: entry.name,
        depth,
        folder: entry.folder === true,
        open: entry.folder === true && open.has(id),
        // What is in an ignored folder is, too.
        ignored: ignored || entry.ignored === true,
        mark: marks.get(id),
        note: undefined,
      }
      rows.push(row)
      if (row.open) inside(id, depth + 1, row.ignored)
    }
  }
  inside("", 0, false)
  return rows
}
