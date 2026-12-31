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

export const nameOf = (path: string): string => path.replace(/\/+$/, "").split("/").at(-1) || path

/** Undefined: there is nothing above it. */
export function parentOf(path: string): string | undefined {
  const bare = path.replace(/\/+$/, "")
  const cut = bare.lastIndexOf("/")
  if (cut < 0) return undefined
  const up = bare.slice(0, cut)
  return up === "" || OF_DISK.test(up) ? `${up}/` : up
}

export const childOf = (folder: string, name: string): string =>
  folder.endsWith("/") ? folder + name : `${folder}/${name}`

const isIn = (path: string, folder: string) => path === folder || path.startsWith(childOf(folder, ""))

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
const diskAt = (path: string, disks: readonly string[]): string | undefined =>
  disks.filter((disk) => isIn(path, disk)).toSorted((a, b) => b.length - a.length)[0]

/**
 * Whether they are copied there. On their own disk they move, and to another one a copy is made, as in the Finder and the
 * Explorer, if the person does not say otherwise. `disks`: where those of their computer begin.
 */
export const isCopy = (held: Held, to: Spot, disks: readonly string[]): boolean => {
  if (held.from !== to.on || held.copies) return true
  return !held.moves && held.paths.some((path) => diskAt(path, disks) !== diskAt(to.path, disks))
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
  const letters = [...name]
  let cut = letters.length - 1
  while (cut > 1 && !fits(letters.slice(0, cut).join(""))) cut--
  const line = letters.slice(0, cut + 1).join("")
  const word = Math.max(line.lastIndexOf(" "), line.slice(0, -1).lastIndexOf("-") + 1)
  const first = word > 0 ? name.slice(0, word) : letters.slice(0, cut).join("")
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

/** As they are shown. Without `foldersFirst` folders are among the files, as in the Finder. */
export function shownOf(
  entries: DiskEntry[],
  { by, down }: Order,
  { showsHidden, foldersFirst }: { showsHidden: boolean; foldersFirst: boolean },
): DiskEntry[] {
  const seen = showsHidden ? entries : entries.filter(({ hidden }) => !hidden)
  const compare = (a: DiskEntry, b: DiskEntry): number => {
    if (by === "changed") return a.changed - b.changed
    if (by === "size") return a.bytes - b.bytes
    return by === "kind" ? compareNames(kindOf(a), kindOf(b)) : 0
  }
  return seen.toSorted(
    (a, b) =>
      (foldersFirst && Number(b.folder ?? 0) - Number(a.folder ?? 0)) ||
      (down ? compare(b, a) : compare(a, b)) ||
      // Those that are the same in that come by their names, whichever way round.
      (by === "name" && down ? compareNames(b.name, a.name) : compareNames(a.name, b.name)),
  )
}

/** One in a list whose folders can be opened in place: `name` is the way from the folder that is shown. */
export type Row = DiskEntry & { depth?: number | undefined; isOpen?: true | undefined }

/** The folder with what is in those of it that are opened in place. `within`: undefined for one that is not. */
export function rowsOf(folder: string, within: (folder: string) => DiskEntry[] | undefined, before = "", depth = 0) {
  const rows: Row[] = []
  for (const entry of within(folder) ?? []) {
    const path = childOf(folder, entry.name)
    const isOpen = entry.folder === true && within(path) !== undefined
    const name = before + entry.name
    rows.push({ ...entry, name, ...(depth > 0 && { depth }), ...(isOpen && { isOpen: true as const }) })
    if (isOpen) rows.push(...rowsOf(path, within, `${name}/`, depth + 1))
  }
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
  const after = names.filter((name) => compareNames(nameOf(name), text) > 0)
  return after.toSorted((a, b) => compareNames(nameOf(a), nameOf(b)))[0] ?? names.at(-1)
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
