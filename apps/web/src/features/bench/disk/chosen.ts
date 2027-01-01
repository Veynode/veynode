import type { DiskEntry } from "@veynode/protocol"
import { atom, getDefaultStore, useAtom } from "jotai"
import { useCallback, useMemo } from "react"

/** What is chosen in a folder, by name. `last`: where the keys go on from. `from`: where a row of them began. */
export type Chosen = {
  names: string[]
  last?: string | undefined
  from?: string | undefined
  /** Not from the list: it is to be brought into view there. */
  isSought?: boolean
}
/** What the list of a folder is kept as, in `left.tsx`. */
export const listOf = (tab: string, on: string, folder: string): string => `disk ${tab} ${on} ${folder}`
export const NOTHING: Chosen = { names: [] }

export type How = "only" | "too" | "through"

/** The person chooses this one: alone, besides the others, or all from the last one up to it. */
export function choose(now: Chosen, all: string[], name: string, how: How): Chosen {
  if (how === "too") {
    const names = now.names.includes(name) ? now.names.filter((one) => one !== name) : [...now.names, name]
    // Taken away, it is not the one that Open or Quick look is about.
    const at = names.includes(name) ? name : names.at(-1)
    return { names, last: at, from: at }
  }
  const from = how === "through" && now.from !== undefined ? all.indexOf(now.from) : -1
  if (from < 0) return { names: [name], last: name, from: name }
  const to = all.indexOf(name)
  return { names: all.slice(Math.min(from, to), Math.max(from, to) + 1), last: name, from: now.from }
}

/** The keys go so many rows on from the last one. */
export function step(now: Chosen, all: string[], by: number, how: "only" | "through"): Chosen {
  if (all.length === 0) return NOTHING
  const at = now.last === undefined ? -1 : all.indexOf(now.last)
  const to = at < 0 ? (by > 0 ? 0 : all.length - 1) : Math.max(0, Math.min(all.length - 1, at + by))
  return choose(now, all, all[to]!, how)
}

/** The keys go to the row under this one, or over it, where so many are in each. Where there is none they stay. */
export function stepRow(now: Chosen, all: string[], by: 1 | -1, across: number, how: "only" | "through"): Chosen {
  const at = now.last === undefined ? -1 : all.indexOf(now.last)
  if (at < 0) return step(now, all, by, how)
  const to = at + by * across
  return to < 0 || to >= all.length ? now : choose(now, all, all[to]!, how)
}

/** Without those that are gone from the folder, or are not shown any more. */
export function stillThere(now: Chosen, all: ReadonlySet<string>): Chosen {
  if (now.names.every((name) => all.has(name))) return now
  const keep = (name: string | undefined) => (name !== undefined && all.has(name) ? name : undefined)
  return { names: now.names.filter((name) => all.has(name)), last: keep(now.last), from: keep(now.from) }
}

const shown = new WeakSet<Chosen>()

/** Whether the list still has to go to it. Once: the reader may scroll on, and the page of the tab may come anew. */
export function isToShow(chosen: Chosen, all: readonly string[]): boolean {
  if (!chosen.isSought || shown.has(chosen) || chosen.last === undefined || !all.includes(chosen.last)) return false
  shown.add(chosen)
  return true
}

/** By tab: the page of one goes when the window gets narrow, and its choice does not. Another folder has none. */
const chosenAtom = atom<ReadonlyMap<string, { folder: string; chosen: Chosen }>>(new Map())

export function useChosen(tab: string, folder: string): [Chosen, (to: Chosen, inFolder?: string) => void] {
  const [kept, keep] = useAtom(
    useMemo(
      () =>
        atom(
          (get) => get(chosenAtom).get(tab),
          (get, set, to: { folder: string; chosen: Chosen }) =>
            set(chosenAtom, new Map([...get(chosenAtom)].filter(([key]) => key !== tab)).set(tab, to)),
        ),
      [tab],
    ),
  )
  const set = useCallback((chosen: Chosen, inFolder = folder) => keep({ folder: inFolder, chosen }), [keep, folder])
  return [kept?.folder === folder ? kept.chosen : NOTHING, set]
}

/** Chooses in a tab from outside of it, also in one that is not there yet, and the list goes to what is chosen. */
export function seek(tab: string, folder: string, names: string[]): void {
  const chosen: Chosen = { names, last: names.at(-1), from: names[0], isSought: true }
  getDefaultStore().set(chosenAtom, (all) => new Map(all).set(tab, { folder, chosen }))
}

/** Display order is the folder's. The order in which the files were picked stays in Chosen. */
export function selectionOf(entries: DiskEntry[], names: string[]) {
  const selected = new Set(names)
  const only = names.length === 1 ? entries.find((entry) => entry.name === names[0]) : undefined
  const items = names.length > 1 ? entries.filter(({ name }) => selected.has(name)) : only ? [only] : []
  const several = names.length > 1 ? items.map(({ name }) => name) : []
  // A selection can outlive the folder data while it reloads.
  const allFiles = selected.size > 0 && items.length === selected.size && items.every((entry) => !entry.folder)
  const weight = items.reduce((sum, entry) => sum + entry.bytes, 0)
  return { selected, items, only, several, allFiles, weight }
}
