import { folded } from "@veynode/protocol/search"

import { MOST, placesIn } from "../../../shell/marks"

/** The lines of a file as they are numbered, to read and to write in: after the end of the last one is another. */
export const linesOf = (text: string): string[] => text.split(/\r?\n/)

/** The offset in the original text, counting lines from 1. The file may have become shorter. */
export function startOfLine(text: string, line: number): number {
  let at = 0
  for (let i = 1; i < line; i++) {
    const end = text.indexOf("\n", at)
    if (end < 0) return text.length
    at = end + 1
  }
  return at
}

/** Just the selected lines, with the same line endings as in chat. */
export function wholeLines(text: string, [first, last]: readonly [number, number]): string {
  if (last < first) return ""
  const from = startOfLine(text, first)
  return text
    .slice(from)
    .split(/\r?\n/, last - first + 1)
    .join("\n")
}

/** `line`: its number. `from`, `to`: where it begins and ends in that. `nth`: of those in the same line, from 0. */
export type PlaceInFile = { line: number; from: number; to: number; nth: number }

/** More than this nobody goes through one by one. */
const MOST_IN_FILE = 10_000

/** Where these letters stand in a file, first to last. `sought` is folded. */
export function placesInFile(lines: string[], sought: string): { places: PlaceInFile[]; more: boolean } {
  const places: PlaceInFile[] = []
  if (!sought) return { places, more: false }
  for (const [i, line] of lines.entries()) {
    if (!folded(line).includes(sought)) continue
    const found = placesIn(line, [sought], MOST + 1)
    if (found.length > MOST || places.length + found.length > MOST_IN_FILE) {
      for (const [nth, [from, to]] of found.slice(0, MOST).entries()) places.push({ line: i + 1, from, to, nth })
      return { places, more: true }
    }
    for (const [nth, [from, to]] of found.entries()) places.push({ line: i + 1, from, to, nth })
  }
  return { places, more: false }
}

/** The first one from there on, or else the first of all. */
export function firstFrom(places: PlaceInFile[], { line, from }: { line: number; from: number }): number {
  let start = 0
  let end = places.length
  while (start < end) {
    const mid = Math.floor((start + end) / 2)
    const place = places[mid]!
    if (place.line > line || (place.line === line && place.from >= from)) end = mid
    else start = mid + 1
  }
  return start < places.length ? start : 0
}
