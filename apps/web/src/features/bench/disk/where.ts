import { sizeOf } from "@veynode/chat/log"
import type { DiskEntry, Session } from "@veynode/protocol"

import type { Bag } from "../../../data/gives"
import type { Place } from "../../../data/nodes"

/** A folder on one of the computers. `on`: its `placeKey`. An empty `path` is what a computer has for what comes to it. */
export type Spot = { on: string; path: string }
/** In `Held.from`: the computer the person sits at, whose files the page gets from the browser. */
export const OUTSIDE = "outside"
/** What the person moves or copies. */
export type Held = {
  from: string
  paths: string[]
  /** They stay where they are too, though it is the same disk. */
  copies?: true | undefined
  /** They go from where they are, though it is to another disk of the same computer. */
  moves?: true | undefined
  /** From `OUTSIDE`, once they are let go: before, a browser only says how many there are. */
  bag?: Bag | undefined
}

/** What the node makes a small copy of, or sends as it is. */
export const PICTURE = /\.(avif|gif|ico|jpe?g|png|svg|webp)$/i
/** Twice as many px as the largest icon has. */
export const THUMB = 256
/** The home folder of a computer, once it has said so: what belongs to no chat is in there. */
export const homeOf = ({ view }: Place): string | undefined => view.global?.session.cwd

const OF_DISK = /^[a-z]:$/i

const withoutSlash = (path: string) => (path.endsWith("/") ? path.replace(/\/+$/, "") : path)

export function nameOf(path: string): string {
  const bare = withoutSlash(path)
  return bare.slice(bare.lastIndexOf("/") + 1) || path
}

/** Undefined: there is nothing above it. */
export function parentOf(path: string): string | undefined {
  const bare = withoutSlash(path)
  const cut = bare.lastIndexOf("/")
  if (cut < 0) return undefined
  const up = bare.slice(0, cut)
  return up === "" || OF_DISK.test(up) ? `${up}/` : up
}

export const childOf = (folder: string, name: string): string =>
  folder.endsWith("/") ? folder + name : `${folder}/${name}`

const isIn = (path: string, folder: string) =>
  path === folder || (path.startsWith(folder) && (folder.endsWith("/") || path[folder.length] === "/"))

/** The way to a folder: from the home folder, which is called as its computer, or from the root on. */
/** Whether this is the folder of a Trash, of a Mac or of Linux. */
export const isTrash = (path: string): boolean => /\/(\.Trash|Trash\/files)$/.test(path)
/** Or anything in one. */
export const isInTrash = (path: string): boolean => /\/(\.Trash|Trash\/files)(\/|$)/.test(path)

export function wayTo(path: string, home: string | undefined, computer: string): { path: string; name: string }[] {
  const way: { path: string; name: string }[] = []
  for (let at: string | undefined = path; at !== undefined; at = parentOf(at)) {
    if (at === home) return [{ path: at, name: computer }, ...way]
    // Where the system keeps it says nothing to the person.
    if (isTrash(at))
      return [...(home === undefined ? [] : [{ path: home, name: computer }]), { path: at, name: "Trash" }, ...way]
    const up = parentOf(at)
    way.unshift({ path: at, name: up === undefined ? `${computer} ${at}` : nameOf(at) })
  }
  return way
}

/** Whether anything would come of these there: a folder does not go into itself, nor a thing to where it is. */
export const goesTo = ({ from, paths, copies }: Held, { on, path }: Spot): boolean =>
  from !== on || (!paths.some((one) => isIn(path, one)) && (copies || paths.some((one) => parentOf(one) !== path)))

/** Which of these a path is on. Undefined: the one that the system is on. */
function diskAt(path: string, disks: readonly string[]): string | undefined {
  let found: string | undefined
  for (const disk of disks) if ((found === undefined || disk.length > found.length) && isIn(path, disk)) found = disk
  return found
}

/**
 * Whether they are copied there. On their own disk they move, and to another one a copy is made, as in the Finder and the
 * Explorer, if the person does not say otherwise. `disks`: where those of their computer begin.
 */
export const isCopy = (held: Held, to: Spot, disks: readonly string[]): boolean => {
  if (held.from !== to.on || held.copies) return true
  if (held.moves || disks.length === 0) return false
  const destination = diskAt(to.path, disks)
  return held.paths.some((path) => diskAt(path, disks) !== destination)
}

export const thingsOf = (paths: string[]): string => (paths.length === 1 ? nameOf(paths[0]!) : `${paths.length} items`)

/** As `sizeOf`, for what may be larger than anything in a chat. */
export const weightOf = (bytes: number): string =>
  bytes < 1000
    ? `${bytes} ${bytes === 1 ? "byte" : "bytes"}`
    : bytes < 999_500_000
      ? sizeOf(bytes)
      : `${(bytes / 1e9).toFixed(1)} GB`

const KINDS: [word: string, ends: RegExp][] = [
  ["image", /^(avif|bmp|gif|heic|ico|jpe?g|png|svg|tiff?|webp)$/],
  ["movie", /^(avi|m4v|mkv|mov|mp4|webm)$/],
  ["audio", /^(aac|aiff?|flac|m4a|mp3|ogg|wav)$/],
  ["archive", /^(7z|bz2|gz|rar|tar|tgz|xz|zip)$/],
  ["document", /^(docx?|json|key|numbers|pages|pdf|pptx?|rtf|toml|xlsx?|xml|ya?ml)$/],
]
const CALLED: Partial<Record<string, string>> = { txt: "Plain text", md: "Markdown", log: "Log", app: "Application" }

/** What the person calls it, by its name: "PNG image", or only its ending where no word is known for it. */
export function kindOf({ name, folder }: Pick<DiskEntry, "name" | "folder">): string {
  if (folder) return "Folder"
  const ending = /[^.]\.([a-z0-9]{1,8})$/i.exec(name)?.[1]
  if (ending === undefined) return "File"
  const known = ending.toLowerCase()
  const word = KINDS.find(([, ends]) => ends.test(known))?.[0]
  return CALLED[known] ?? [ending.toUpperCase(), word].filter(Boolean).join(" ")
}

/** "3 documents, 1 folder". */
export function countOf(entries: Pick<DiskEntry, "folder">[]): string {
  const folders = entries.filter(({ folder }) => folder).length
  const say = (count: number, what: string) => (count === 0 ? [] : [`${count} ${what}${count === 1 ? "" : "s"}`])
  return [...say(entries.length - folders, "document"), ...say(folders, "folder")].join(", ")
}

/** The text without its middle, as long as it `fits`. */
function withoutMiddle(text: string, fits: (text: string) => boolean): string {
  if (fits(text)) return text
  const letters = [...text]
  let [least, most] = [0, letters.length - 1]
  const keep = (count: number) =>
    `${letters.slice(0, Math.ceil(count / 2)).join("")}…${letters.slice(letters.length - Math.floor(count / 2)).join("")}`
  while (least < most) {
    const count = Math.ceil((least + most) / 2)
    if (fits(keep(count))) least = count
    else most = count - 1
  }
  return keep(least)
}

/** A name in two lines at most, broken after a word. What does not fit is taken out of the middle of the second. */
export function shortened(name: string, fits: (text: string) => boolean): string[] {
  if (fits(name)) return [name]
  // Plain letters and ideographs grow from left to right. Joining scripts, combining
  // marks and emoji sequences can narrow a prefix, so keep checking those from the end.
  let prefix: string
  let line: string
  if (name.length > 1 && /^[ -~\u4e00-\u9fff]+$/.test(name)) {
    let cut = 1
    let end = name.length
    while (cut + 1 < end) {
      const mid = Math.floor((cut + end) / 2)
      if (fits(name.slice(0, mid))) cut = mid
      else end = mid
    }
    prefix = name.slice(0, cut)
    line = name.slice(0, cut + 1)
  } else {
    const letters = [...name]
    let cut = letters.length - 1
    while (cut > 1 && !fits(letters.slice(0, cut).join(""))) cut--
    prefix = letters.slice(0, cut).join("")
    line = letters.slice(0, cut + 1).join("")
  }
  const word = Math.max(line.lastIndexOf(" "), line.slice(0, -1).lastIndexOf("-") + 1)
  const first = word > 0 ? name.slice(0, word) : prefix
  return [first, withoutMiddle(name.slice(first.length).trimStart(), fits)]
}

export const VIEWS = ["list", "icons", "columns", "gallery"] as const
export type View = (typeof VIEWS)[number]
/** The one of the two that a phone has room for. */
export const phoneViewOf = (wanted: View) => (wanted === "icons" || wanted === "gallery" ? "icons" : "list")

export const SORTS = ["name", "changed", "size", "kind"] as const
export type Sort = (typeof SORTS)[number]
export const SORT_NAMES: Record<Sort, string> = { name: "Name", changed: "Date modified", size: "Size", kind: "Kind" }
/** `down`: from Z to A, the newest or the largest first. */
export type Order = { by: Sort; down: boolean }
const BY_NAME: Order = { by: "name", down: false }

/** Asked for by the same once more it is the other way round. When and how large begin with the most. */
export const orderBy = (now: Order, by: Sort): Order => ({
  by,
  down: now.by === by ? !now.down : by === "changed" || by === "size",
})

export function orderOf(saved: unknown): Order {
  const { by, down } = (saved ?? {}) as Partial<Order>
  const known = SORTS.find((sort) => sort === by)
  return known ? { by: known, down: down === true } : BY_NAME
}

const { compare: compareNames } = new Intl.Collator("en", { numeric: true })

/** Order the kinds once, then sort names only within each kind. */
function byKind(entries: DiskEntry[], foldersFirst: boolean, down: boolean): DiskEntry[] {
  const labels = entries.map(kindOf)
  const kinds = new Set(labels)
  const compare = (a: string, b: string) => (down ? compareNames(b, a) : compareNames(a, b))
  // With fewer than two files per kind on average, sorting directly costs less than grouping.
  if (kinds.size * 2 > entries.length) {
    return entries
      .map((_, i) => i)
      .sort(
        (a, b) =>
          (foldersFirst && Number(entries[b]!.folder ?? 0) - Number(entries[a]!.folder ?? 0)) ||
          compare(labels[a]!, labels[b]!) ||
          compareNames(entries[a]!.name, entries[b]!.name),
      )
      .map((i) => entries[i]!)
  }

  const folders: DiskEntry[] = []
  const groups: DiskEntry[][] = foldersFirst ? [folders] : []
  const groupOf = new Map<string, DiskEntry[]>()
  const order = [...kinds].sort(compare)
  // Numeric collation can tie different labels, like X2 and X02. Their names go together.
  for (let i = 0; i < order.length; i++) {
    const kind = order[i]!
    if (i === 0 || compareNames(order[i - 1]!, kind) !== 0) groups.push([])
    groupOf.set(kind, groups.at(-1)!)
  }
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!
    const group = foldersFirst && entry.folder ? folders : groupOf.get(labels[i]!)!
    group.push(entry)
  }
  const sorted: DiskEntry[] = []
  for (const group of groups) {
    group.sort((a, b) => compareNames(a.name, b.name))
    for (const entry of group) sorted.push(entry)
  }
  return sorted
}

/** As they are shown. Without `foldersFirst` folders are among the files, as in the Finder. */
export function shownOf(
  entries: DiskEntry[],
  { by, down }: Order,
  { showsHidden, foldersFirst }: { showsHidden: boolean; foldersFirst: boolean },
): DiskEntry[] {
  const seen = showsHidden ? entries : entries.filter(({ hidden }) => !hidden)
  if (by === "kind") return byKind(seen, foldersFirst, down)
  const compare = (a: DiskEntry, b: DiskEntry): number => {
    if (by === "changed") return a.changed - b.changed
    if (by === "size") return a.bytes - b.bytes
    return 0
  }
  return seen.toSorted(
    (a, b) =>
      (foldersFirst && Number(b.folder ?? 0) - Number(a.folder ?? 0)) ||
      (down ? compare(b, a) : compare(a, b)) ||
      // Those that are the same in that come by their names, whichever way round.
      (by === "name" && down ? compareNames(b.name, a.name) : compareNames(a.name, b.name)),
  )
}

/** Opening a child leaves the query results of the other folders in the same order. */
export function orderedBy(order: Order, options: { showsHidden: boolean; foldersFirst: boolean }) {
  const sorted = new WeakMap<DiskEntry[], DiskEntry[]>()
  return (entries: DiskEntry[]) => {
    let rows = sorted.get(entries)
    if (!rows) {
      rows = shownOf(entries, order, options)
      sorted.set(entries, rows)
    }
    return rows
  }
}

/** One in a list whose folders can be opened in place: `name` is the way from the folder that is shown. */
export type Row = DiskEntry & { depth?: number | undefined; isOpen?: true | undefined }

/** The folder with what is in those of it that are opened in place. `within`: undefined for one that is not. */
export function rowsOf(folder: string, within: (folder: string) => DiskEntry[] | undefined) {
  const rows: Row[] = []
  const add = (parent: string, entries: DiskEntry[], before: string, depth: number) => {
    for (const entry of entries) {
      const path = entry.folder ? childOf(parent, entry.name) : undefined
      const inside = path === undefined ? undefined : within(path)
      const row: Row = depth ? { ...entry, name: before + entry.name, depth } : entry
      if (inside && path !== undefined) {
        rows.push({ ...row, isOpen: true })
        add(path, inside, row.name + "/", depth + 1)
      } else rows.push(row)
    }
  }
  add(folder, within(folder) ?? [], "", 0)
  return rows
}

/** Without what is in another one of them, which goes wherever that goes. */
export function topsOf(names: string[]): string[] {
  const all = new Set(names)
  return names.filter((name) => {
    for (let cut = name.lastIndexOf("/"); cut > 0; cut = name.lastIndexOf("/", cut - 1))
      if (all.has(name.slice(0, cut))) return false
    return true
  })
}

/** A name that none of these is, whatever their letters are like: a Mac makes no difference between large and small. */
export function freeAmong(names: string[], wanted: string): string {
  const all = new Set(names.map((name) => name.toLowerCase()))
  if (!all.has(wanted.toLowerCase())) return wanted
  for (let i = 2; ; i++) if (!all.has(`${wanted} ${i}`.toLowerCase())) return `${wanted} ${i}`
}

/** The one that is meant by its first letters: if none begins like that, the next one after it. */
export function typedOf(names: string[], text: string): string | undefined {
  const begins = names.find((name) => nameOf(name).toLowerCase().startsWith(text))
  if (begins !== undefined) return begins
  let next: string | undefined
  let best: string | undefined
  for (const path of names) {
    const name = nameOf(path)
    if (compareNames(name, text) > 0 && (best === undefined || compareNames(name, best) < 0)) {
      next = path
      best = name
    }
  }
  return next ?? names.at(-1)
}

/** The folders chats were in last, on any computer, each once. */
export function recentFolders<T>(
  chats: { on: T; session: Pick<Session, "cwd" | "updatedAt" | "noFolder"> }[],
  homeOf: (on: T) => string | undefined,
  most: number,
): { on: T; path: string }[] {
  const found: { on: T; path: string }[] = []
  for (const { on, session } of chats.toSorted((a, b) => b.session.updatedAt - a.session.updatedAt)) {
    const { cwd: path, noFolder } = session
    if (noFolder || path === homeOf(on) || found.some((one) => one.on === on && one.path === path)) continue
    found.push({ on, path })
    if (found.length === most) break
  }
  return found
}
