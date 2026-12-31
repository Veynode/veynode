import type { StickerKind } from "@veynode/ui"
import { atom, getDefaultStore } from "jotai"

import type { Spot } from "./where"

/** A transfer that has ended, which the card says in place of the line with its bar. */
export type Finished = {
  id: string
  says: string
  detail?: string | undefined
  sticker: StickerKind
  /** The folder that has it now. */
  show?: Spot | undefined
  /** What is new in that folder, by name: it is chosen there when it is shown. */
  names?: string[] | undefined
  undo?: (() => void) | undefined
}

export const finishedAtom = atom<Finished[]>([])

/** Those that the card has had a line of: how one of them ends is told there, and not by a toast. */
export const carded = new Set<string>()

/** So long a line stays that nobody points at. */
export const STAYS_MS = 8000

const store = getDefaultStore()

export function finish(one: Finished): void {
  store.set(finishedAtom, (all) => [...all.filter(({ id }) => id !== one.id), one])
}

export const dismiss = (id: string): void => {
  carded.delete(id)
  store.set(finishedAtom, (all) => all.filter((one) => one.id !== id))
}
