import { atom, getDefaultStore, useAtom } from "jotai"
import { useCallback, useMemo } from "react"

/** How the files of a session are looked at. It outlasts the tab, which is only there while it is in front. */
type Look = {
  /** The open folders, by path. */
  open: ReadonlySet<string>
  /** The file that is shown, by its path in the folder of the session. */
  file: string | undefined
  /** All that were shown, and may have been written in. */
  seen: ReadonlySet<string>
  /** What is looked for. */
  text: string
}

const FIRST: Look = { open: new Set(), file: undefined, seen: new Set(), text: "" }
const looksAtom = atom<ReadonlyMap<string, Look>>(new Map())

/** The files that were shown there, also while the tab is not in front. */
export const seenIn = (sessionId: string): ReadonlySet<string> =>
  (getDefaultStore().get(looksAtom).get(sessionId) ?? FIRST).seen

export function useLook(sessionId: string): [Look, (change: Partial<Omit<Look, "seen">>) => void] {
  const [look, change] = useAtom(
    useMemo(
      () =>
        atom(
          (get) => get(looksAtom).get(sessionId) ?? FIRST,
          (get, set, to: Partial<Omit<Look, "seen">>) => {
            const all = get(looksAtom)
            const before = all.get(sessionId) ?? FIRST
            const seen = to.file === undefined ? before.seen : new Set(before.seen).add(to.file)
            set(looksAtom, new Map(all).set(sessionId, { ...before, ...to, seen }))
          },
        ),
      [sessionId],
    ),
  )
  return [look, useCallback((to) => change(to), [change])]
}
