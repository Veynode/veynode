import type { VirtualListPosition } from "@veynode/virtual-list"
import { atom, getDefaultStore, useAtom } from "jotai"
import { useMemo } from "react"

import { savedBySession, strings } from "../../../shell/use-saved"

type Tree = { open: string[]; file: string | undefined }

const relative = (path: string) =>
  !!path && !path.includes("\\") && path.split("/").every((part) => part && part !== "." && part !== "..")

function readTree(saved: unknown): Tree {
  const { open, file } = (saved ?? {}) as Record<string, unknown>
  return { open: strings(open).filter(relative), file: typeof file === "string" && relative(file) ? file : undefined }
}

const treeAtom = savedBySession("file-trees", readTree)

/** File rows have a fixed height, so the path and its offset suffice. */
export const positionAtom = savedBySession("file-positions", (saved): VirtualListPosition | undefined => {
  const { key, top } = (saved ?? {}) as Record<string, unknown>
  return typeof key === "string" && typeof top === "number" && Number.isFinite(top) ? { key, top } : undefined
})

type Look = { open: ReadonlySet<string>; file: string | undefined; text: string; seen: ReadonlySet<string> }
type Change = Partial<Omit<Look, "seen">>
const looksAtom = atom<ReadonlyMap<string, Look>>(new Map())

/** Search and the files visited for unsaved edits last only as long as the page. */
export function lookAtom(sessionId: string) {
  const tree = treeAtom(sessionId)
  const current = atom((get): Look => {
    const visit = get(looksAtom).get(sessionId)
    if (visit) return visit
    const { open, file } = get(tree)
    return { open: new Set(open), file, text: "", seen: new Set(file === undefined ? [] : [file]) }
  })
  return atom(
    (get) => get(current),
    (get, set, change: Change) => {
      const before = get(current)
      const seen = change.file === undefined ? before.seen : new Set(before.seen).add(change.file)
      const next = { ...before, ...change, seen }
      set(looksAtom, new Map(get(looksAtom)).set(sessionId, next))
      if (next.open !== before.open || next.file !== before.file) set(tree, { open: [...next.open], file: next.file })
    },
  )
}

export const seenIn = (sessionId: string): ReadonlySet<string> => getDefaultStore().get(lookAtom(sessionId)).seen

export function useLook(sessionId: string): [Look, (change: Change) => void] {
  return useAtom(useMemo(() => lookAtom(sessionId), [sessionId]))
}
