import type { Folder } from "@veynode/protocol"
import { folded, wordsIn } from "@veynode/protocol/search"

import { folderName } from "./folder-name"

export type Range = [from: number, to: number]

export type FolderMatch = {
  /** Lower is stronger: 0 exact, 1 prefix, 2 segment prefix, 3 substring, 4 initials. */
  rank: number
  ranges: Range[]
}

export type FilteredFolder = Folder["folders"][number] & {
  ranges: Range[]
}

export type FilteredRecent = {
  path: string
  name: string
  ranges: Range[]
  /** Shown when the match came from the folder's parent path rather than its own name. */
  detail?: string
}

export type PathTarget = {
  /** Undefined opens the home folder on the node. */
  path: string | undefined
  label: string
  detail: string
  kind: "up" | "home" | "path"
}

/** A folder request that is currently in flight; `path === undefined` opens the home folder. */
export type Opening = { path: string | undefined }

export type EnterOption =
  | { kind: "path"; target: PathTarget }
  | { kind: "recent"; path: string }
  | { kind: "folder"; path: string }

export type EnterAction =
  | { kind: "open-target"; target: PathTarget }
  | { kind: "open-folder"; path: string }
  | { kind: "choose"; path: string }
  | undefined

const HOME_PREFIX = /^(?:[a-z]:)?[\\/](?:home|users)[\\/][^\\/]+/i
const SEPARATOR = /[-_.\s/\\]/
const UPPER = /^\p{Lu}$/u
const LOWER_OR_DIGIT = /^[\p{Ll}\p{Nd}]$/u
const LETTER_OR_DIGIT = /^[\p{L}\p{Nd}]$/u

function searchFor(query: string) {
  const trimmed = query.trim()
  const compact = folded(trimmed)
  const words = wordsIn(trimmed)
  const initials = words.length === 1 && !/\s/.test(trimmed) && compact.length >= 2 ? [...compact] : undefined
  return { compact, words, initials }
}

/** Segment boundaries and offsets depend on the name, not the words being typed. */
function indexName(name: string) {
  const text = name.normalize("NFC")
  const places: Range[] | undefined = /^\p{ASCII}*$/u.test(text) ? undefined : []
  const chars = places ? [...text] : text
  let low = places ? "" : text.toLowerCase()
  let offset = 0
  const segmentStarts: number[] = []

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!
    const prev = i > 0 ? chars[i - 1]! : ""
    const next = i + 1 < chars.length ? chars[i + 1]! : ""
    const startOfFolded = places ? low.length : i
    const isBoundary =
      i === 0 ||
      (SEPARATOR.test(prev) && LETTER_OR_DIGIT.test(ch)) ||
      (UPPER.test(ch) && LOWER_OR_DIGIT.test(prev)) ||
      (UPPER.test(ch) && UPPER.test(prev) && LOWER_OR_DIGIT.test(next))
    if (isBoundary) segmentStarts.push(startOfFolded)

    if (!places) continue
    const piece = folded(ch)
    for (let k = 0; k < piece.length; k++) places.push([offset, offset + ch.length])
    low += piece
    offset += ch.length
  }

  return { name, low, places, segmentStarts }
}

type Indexed = ReturnType<typeof indexName>
const names = new WeakMap<Folder["folders"][number], Indexed>()
function indexOf(folder: Folder["folders"][number]) {
  const known = names.get(folder)
  if (known?.name === folder.name) return known
  const index = indexName(folder.name)
  names.set(folder, index)
  return index
}

/**
 * Matches a folder name against a search query, returning its match rank and character ranges (in NFC form) to
 * highlight. Prefers exact, prefix, word/camelCase boundary, substring, and finally multi-segment initial matches.
 */
export function matchFolder(name: string, query: string): FolderMatch | undefined {
  return match(indexName(name), searchFor(query))
}

function match(
  { low, places, segmentStarts }: Indexed,
  { words, compact, initials }: ReturnType<typeof searchFor>,
): FolderMatch | undefined {
  if (words.length === 0) return { rank: 0, ranges: [] }
  const range = (i: number, length: number): Range =>
    places ? [places[i]![0], places[i + length - 1]![1]] : [i, i + length]
  const allFound = words.every((word) => low.includes(word))

  if (allFound) {
    const ranges: Range[] = []
    for (const word of words) {
      for (let i = low.indexOf(word); i >= 0; i = low.indexOf(word, i + word.length)) {
        ranges.push(range(i, word.length))
      }
    }
    const merged = mergeRanges(ranges)
    if (low === compact) return { rank: 0, ranges: merged }
    if (low.startsWith(compact)) return { rank: 1, ranges: merged }
    if (words.every((word) => segmentStarts.some((start) => low.startsWith(word, start))))
      return { rank: 2, ranges: merged }
    return { rank: 3, ranges: merged }
  }

  // Acronym / segment-initial match (e.g. "odc" -> "openDataContext", "nm" -> "node_modules", "ds" -> "docs-site").
  if (initials && segmentStarts.length >= compact.length) {
    const picked = pickInitials(low, segmentStarts, initials)
    if (picked) {
      const ranges = mergeRanges(picked.map((at) => range(at, 1)))
      return { rank: 4, ranges }
    }
  }

  return undefined
}

/** Matches query characters in order against segment start positions, preferring earlier starts. */
function pickInitials(low: string, starts: readonly number[], tokens: readonly string[]): number[] | undefined {
  const picked: number[] = []
  let from = 0
  for (const token of tokens) {
    let matched = -1
    for (let i = from; i < starts.length; i++) {
      if (low.startsWith(token, starts[i]!)) {
        matched = i
        break
      }
    }
    if (matched < 0) return undefined
    picked.push(starts[matched]!)
    from = matched + 1
  }
  return picked
}

/** Merges overlapping or adjacent highlight ranges in sorted order. */
function mergeRanges(ranges: Range[]): Range[] {
  if (ranges.length <= 1) return ranges
  const sorted = ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const merged: Range[] = [sorted[0]!]
  for (let i = 1; i < sorted.length; i++) {
    const [from, to] = sorted[i]!
    const last = merged[merged.length - 1]!
    if (from <= last[1]) last[1] = Math.max(last[1], to)
    else merged.push([from, to])
  }
  return merged
}

/** Splits text into alternating plain and highlighted segments from NFC ranges. */
export function highlightPieces(text: string, ranges: readonly Range[]): { text: string; hit: boolean }[] {
  const normalized = text.normalize("NFC")
  if (ranges.length === 0) return [{ text: normalized, hit: false }]
  const pieces: { text: string; hit: boolean }[] = []
  let cursor = 0
  for (const [from, to] of ranges) {
    if (from > cursor) pieces.push({ text: normalized.slice(cursor, from), hit: false })
    if (to > from) pieces.push({ text: normalized.slice(from, to), hit: true })
    cursor = Math.max(cursor, to)
  }
  if (cursor < normalized.length) pieces.push({ text: normalized.slice(cursor), hit: false })
  return pieces
}

/** Filters and ranks subfolders of the current directory, preserving original order within each rank. */
export function filterFolders(folders: readonly Folder["folders"][number][], query: string): FilteredFolder[] {
  if (!query.trim()) return folders.map((one) => ({ ...one, ranges: [] }))
  const search = searchFor(query)
  const ranks: FilteredFolder[][] = [[], [], [], [], []]
  for (const folder of folders) {
    const hit = match(indexOf(folder), search)
    if (hit) ranks[hit.rank]!.push({ path: folder.path, name: folder.name, ranges: hit.ranges })
  }
  return ranks.flat()
}

/**
 * Filters and ranks recent folders by folder name. Multi-word queries (e.g. "work web") also match against the path
 * below home so folders sharing a name can be told apart without ancestor names hijacking single-word filters.
 */
export function filterRecent(recent: readonly string[], query: string): FilteredRecent[] {
  const search = searchFor(query)
  const { words } = search
  if (words.length === 0) return recent.map((path) => ({ path, name: folderName(path), ranges: [] }))
  const ranks: FilteredRecent[][] = [[], [], [], [], [], []]
  for (const path of recent) {
    const name = folderName(path)
    const hit = match(indexName(name), search)
    if (hit) ranks[hit.rank]!.push({ path, name, ranges: hit.ranges })
    else if (words.length >= 2) {
      const belowHome = folded(path.replace(HOME_PREFIX, ""))
      if (words.every((word) => belowHome.includes(word)))
        ranks[5]!.push({ path, name, ranges: [], detail: shortPath(path) })
    }
  }
  return ranks.flat()
}

const shortPath = (path: string) => path.replace(HOME_PREFIX, "~")

/** Resolves the destination when stepping up one folder (`..`, `../`, `Alt+ArrowUp`). */
export function parentMove(folder: Folder | undefined, opening?: Opening): { to: string | undefined } | undefined {
  if (opening !== undefined) {
    if (opening.path === undefined) return undefined
    const up = parentPath(opening.path)
    if (!up) return undefined
    return up === "~" ? { to: undefined } : { to: up }
  }
  return folder?.parent ? { to: folder.parent } : undefined
}

/**
 * When the user types a trailing `/` or `\` after `..`, `~`, or an exact subfolder name, jumps straight into that
 * directory so they can keep typing to filter inside it. Ignored on paste or deletion, and never jumps into a stale
 * subfolder while another folder request is still in flight.
 */
export function instantPathMove(
  prev: string,
  next: string,
  folder: Folder | undefined,
  opening?: Opening,
): { to: string | undefined } | undefined {
  if (next.length !== prev.length + 1) return undefined
  if (!/[\\/]$/.test(next) || /[\\/]$/.test(prev)) return undefined
  const head = next.slice(0, -1).trim()
  if (head === "..") return parentMove(folder, opening)
  if (head === "~") return { to: undefined }
  if (!head || /[\\/]/.test(head) || !folder || opening !== undefined) return undefined
  const wanted = folded(head)
  const exact =
    folder.folders.find((one) => one.name === head) ?? folder.folders.find((one) => folded(one.name) === wanted)
  return exact ? { to: exact.path } : undefined
}

const isTilde = (value: string) => value === "~" || value.startsWith("~/") || value.startsWith("~\\")

/** Computes the parent directory of an in-flight POSIX, Windows, or tilde path. */
function parentPath(path: string): string | null {
  if (isTilde(path)) {
    const rest = path.slice(1).replace(/^[\\/]+|[\\/]+$/g, "")
    if (!rest) return null
    const cut = Math.max(rest.lastIndexOf("/"), rest.lastIndexOf("\\"))
    return cut < 0 ? "~" : `~/${rest.slice(0, cut).replaceAll("\\", "/")}`
  }
  const drive = /^[a-zA-Z]:/.exec(path)?.[0]
  const rest = path.slice(drive ? drive.length : 0).replace(/[\\/]+$/, "")
  if (!rest || rest === "/" || rest === "\\") return drive ? "/" : null
  const cut = Math.max(rest.lastIndexOf("/"), rest.lastIndexOf("\\"))
  if (cut <= 0) return drive ? `${drive.toUpperCase()}/` : path.startsWith("/") ? "/" : null
  return `${drive ? drive.toUpperCase() : ""}${rest.slice(0, cut).replaceAll("\\", "/")}`
}

const isAbsolute = (value: string) => value.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith("\\\\")

/** Strips trailing slashes while keeping POSIX `/` and Windows `C:/` roots intact. */
function normalizeAbsolute(value: string): string {
  if (/^\/+$/.test(value)) return "/"
  if (/^[a-zA-Z]:[\\/]+$/.test(value)) return `${value[0]!.toUpperCase()}:/`
  return value.replace(/[\\/]+$/, "")
}

/** Resolves a relative path against a POSIX, Windows, or in-flight tilde base path. */
function resolveRelative(base: string, rel: string): string | undefined {
  const relParts = rel.split(/[\\/]/).filter(Boolean)
  if (isTilde(base)) {
    const parts = base === "~" ? [] : base.slice(2).split(/[\\/]/).filter(Boolean)
    for (const part of relParts) {
      if (part === ".") continue
      if (part === "..") {
        // Cannot step above `~` until the node has resolved the home directory.
        if (parts.length === 0) return undefined
        parts.pop()
      } else {
        parts.push(part)
      }
    }
    return parts.length === 0 ? "~" : `~/${parts.join("/")}`
  }
  const drive = /^[a-zA-Z]:/.exec(base)?.[0]
  // A share of Windows begins with two.
  const prefix = drive ? `${drive.toUpperCase()}/` : (/^[\\/]{1,2}/.exec(base)?.[0].replaceAll("\\", "/") ?? "")
  const baseParts = base
    .slice(drive ? drive.length : 0)
    .split(/[\\/]/)
    .filter(Boolean)
  const parts = [...baseParts]
  for (const part of relParts) {
    if (part === ".") continue
    if (part === "..") parts.pop()
    else parts.push(part)
  }
  const joined = `${prefix}${parts.join("/")}`
  return joined || undefined
}

/**
 * Recognises explicit path input (`..`, `~`, `~/...`, `/abs/path`, `C:\path`, or relative `a/b`) so pasting or typing
 * a path offers a direct navigation row. Uses `opening` only while that request is still in flight; otherwise uses the
 * loaded `folder`.
 */
export function pathTarget(query: string, folder: Folder | undefined, opening?: Opening): PathTarget | undefined {
  const trimmed = query.trim()
  if (!trimmed) return undefined
  if (trimmed === "..") {
    const up = parentMove(folder, opening)
    if (!up) return undefined
    if (up.to === undefined) return { path: undefined, label: "Home", detail: "~", kind: "home" }
    return { path: up.to, label: folderName(up.to) || up.to, detail: up.to, kind: "up" }
  }
  if (trimmed === "~") return { path: undefined, label: "Home", detail: "~", kind: "home" }
  if (/^~[\\/]/.test(trimmed)) {
    const cleaned = trimmed.replace(/[\\/]+$/, "")
    if (cleaned === "~") return { path: undefined, label: "Home", detail: "~", kind: "home" }
    return { path: cleaned, label: folderName(cleaned), detail: cleaned, kind: "path" }
  }
  if (isAbsolute(trimmed)) {
    const cleaned = normalizeAbsolute(trimmed)
    return { path: cleaned, label: folderName(cleaned) || cleaned, detail: cleaned, kind: "path" }
  }
  const base = opening !== undefined ? (opening.path ?? "~") : folder?.path
  if (/[\\/]/.test(trimmed) && base) {
    const resolved = resolveRelative(base, trimmed)
    if (!resolved) return undefined
    if (resolved === "~") return { path: undefined, label: "Home", detail: "~", kind: "home" }
    return { path: resolved, label: folderName(resolved) || resolved, detail: resolved, kind: "path" }
  }
  return undefined
}

/**
 * What pressing Enter (or Cmd/Ctrl+Enter) does. While another folder is still being opened, ignores stale subfolder
 * rows and current-folder confirmation so a rapid second Enter cannot choose the previous directory.
 */
export function enterAction({
  active,
  hasQuery,
  useDirectly,
  folder,
  isOpening,
}: {
  active: EnterOption | undefined
  hasQuery: boolean
  useDirectly: boolean
  folder: Folder | undefined
  isOpening: boolean
}): EnterAction {
  if (active) {
    if (active.kind === "path") return { kind: "open-target", target: active.target }
    if (active.kind === "recent") return { kind: "choose", path: active.path }
    if (isOpening) return undefined
    return useDirectly ? { kind: "choose", path: active.path } : { kind: "open-folder", path: active.path }
  }
  if (isOpening) return undefined
  if ((!hasQuery || useDirectly) && folder && !folder.isKept) return { kind: "choose", path: folder.path }
  return undefined
}

/** Mirrors `createFolder` on the node: a single valid folder name with no path separators. */
export function isValidFolderName(value: string): boolean {
  const name = value.trim()
  return name.length > 0 && !/[/\\\0]/.test(name) && name !== "." && name !== ".."
}
