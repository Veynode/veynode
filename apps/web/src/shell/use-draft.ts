import { useState } from "react"

import { unsent } from "../data/unsent"

/** What was changed in a form, by what it is about. */
const kept = new Map<string, object>()
unsent.onClear(() => kept.clear())

export const drafts = {
  /** The form as it was left, and else as it begins. */
  of: <T extends object>(about: string, first: T): T => ({ ...first, ...kept.get(about) }),
  change: (about: string, change: object): void => void kept.set(about, { ...kept.get(about), ...change }),
  drop: (about: string): void => void kept.delete(about),
}

/**
 * What is written in the form of a dialog. A finger swipes a dialog away by accident, too: opened again, it has what was
 * written. `drop`: it was sent, and the next time the form begins anew.
 *
 * As long as the page is there, and nowhere else: there may be keys in it. A password does not even go in here.
 */
export function useDraft<T extends object>(about: string, first: T) {
  const [now, setNow] = useState(() => drafts.of(about, first))
  return {
    now,
    change: (change: Partial<T>) => {
      drafts.change(about, change)
      setNow((before) => ({ ...before, ...change }))
    },
    // It stays in the form, which is still seen while it leaves.
    drop: () => drafts.drop(about),
  }
}
