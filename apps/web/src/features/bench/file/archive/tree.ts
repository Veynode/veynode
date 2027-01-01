import type { Packed } from "./zip-list"

export type Row = { id: string; name: string; depth: number; folder: boolean; open: boolean; bytes: number }
type Node = { name: string; path: string; bytes: number; inside?: Map<string, Node> }

const { compare } = new Intl.Collator("en", { numeric: true })

/** The files as folders have them. Many zips do not name their folders. A folder has the size of all in it. */
export function treeOf(entries: Packed[]): Node {
  const root: Node = { name: "", path: "", bytes: 0, inside: new Map() }
  for (const { path, bytes } of entries) {
    const parts = path.split("/").filter((part) => part !== "" && part !== ".")
    const isFolder = path.endsWith("/")
    let at = root
    at.bytes += bytes
    for (const [i, name] of parts.entries()) {
      at.inside ??= new Map()
      let next = at.inside.get(name)
      if (!next) at.inside.set(name, (next = { name, path: at.path ? at.path + "/" + name : name, bytes: 0 }))
      next.bytes += bytes
      if (isFolder || i < parts.length - 1) next.inside ??= new Map()
      at = next
    }
  }
  return root
}

/** So many files are seen at once without opening a folder. */
const FEW = 60

/** The folders that are open at first: all where that is not much, else those that have nothing beside them. */
export function openAtFirst(root: Node, count: number): ReadonlySet<string> {
  const open = new Set<string>()
  const add = ({ inside }: Node) => {
    if (!inside || (count > FEW && inside.size !== 1)) return
    for (const folder of inside.values()) {
      if (!folder.inside) continue
      open.add(folder.path)
      add(folder)
    }
  }
  add(root)
  return open
}

// A new archive builds a new tree. Only order folders when they are first shown.
const ordered = new WeakMap<Map<string, Node>, Node[]>()

/** The rows that are seen, folders first. */
export function rowsOf(root: Node, open: ReadonlySet<string>): Row[] {
  const rows: Row[] = []
  const add = ({ inside }: Node, depth: number) => {
    if (!inside) return
    let all = ordered.get(inside)
    if (!all) {
      all = [...inside.values()].sort((a, b) => Number(!a.inside) - Number(!b.inside) || compare(a.name, b.name))
      ordered.set(inside, all)
    }
    for (const one of all) {
      const isOpen = open.has(one.path)
      rows.push({
        id: one.path,
        name: one.name,
        depth,
        folder: one.inside !== undefined,
        open: isOpen,
        bytes: one.bytes,
      })
      if (isOpen) add(one, depth + 1)
    }
  }
  add(root, 0)
  return rows
}
