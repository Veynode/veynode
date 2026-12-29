import { atom, getDefaultStore, useAtomValue } from "jotai"
import { useMemo } from "react"

/** Nobody goes back further. */
const MOST = 50
const NONE: readonly string[] = []

/** By whose they are, the tabs that were in front on this device, the last one first. Also those that are closed by now. */
const recentAtom = atom<ReadonlyMap<string, readonly string[]>>(new Map())

export const recentOf = (whose: string): readonly string[] => getDefaultStore().get(recentAtom).get(whose) ?? NONE

/** The same, as it changes. */
export const useRecent = (whose: string): readonly string[] =>
  useAtomValue(useMemo(() => atom((get) => get(recentAtom).get(whose) ?? NONE), [whose]))

/** This one is in front now. */
export function keepRecent(whose: string, tab: string): void {
  const before = recentOf(whose)
  if (before[0] === tab) return
  const next = [tab, ...before.filter((one) => one !== tab)].slice(0, MOST)
  getDefaultStore().set(recentAtom, (all) => new Map(all).set(whose, next))
}
