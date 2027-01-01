/**
 * Which window of `vn desktop` shows which tabs of Global. A window that was opened for a tab has only its own, and the
 * others do not show those. Nothing of it is known to the node: every other device has them all.
 */
export type Shares = {
  /** Undefined: this window has all that no other one has. */
  mine: readonly string[] | undefined
  /** What the windows of the other kind have, by window. */
  others: ReadonlyMap<string, readonly string[]>
}

/** Instead of a window: on their way to one that is not there yet. */
const COMING = ""

const without = (keys: readonly string[], gone: readonly string[]) => keys.filter((key) => !gone.includes(key))

function change({ others }: Shares, by: (keys: readonly string[], window: string) => readonly string[]) {
  return new Map(
    [...others].map(([window, keys]) => [window, by(keys, window)] as const).filter(([, { length }]) => length),
  )
}

export const isAway = ({ others }: Shares, key: string) => [...others.values()].some((keys) => keys.includes(key))

export const isHere = (shares: Shares, key: string) => shares.mine?.includes(key) ?? !isAway(shares, key)

/** This window shows it from now on. */
export const taken = (shares: Shares, key: string): Shares => ({
  mine: shares.mine && [...without(shares.mine, [key]), key],
  others: change(shares, (keys) => without(keys, [key])),
})

/** This window does not show it any more. */
export const given = (shares: Shares, key: string): Shares => ({
  ...shares,
  mine: shares.mine && without(shares.mine, [key]),
})

/** A window says what it has. What it took from another one is no longer there. */
export function heard(shares: Shares, window: string, has: readonly string[]): Shares {
  const others = change(shares, (keys) => without(keys, has))
  others.delete(window)
  if (has.length > 0) others.set(window, has)
  return { mine: shares.mine && without(shares.mine, has), others }
}

/** A new window is to show it. */
export const leaving = (shares: Shares, key: string): Shares =>
  heard(given(shares, key), COMING, [...(shares.others.get(COMING) ?? []), key])

/** It never got there. */
export const stayed = (shares: Shares, key: string): Shares => ({
  ...shares,
  others: change(shares, (keys, window) => (window === COMING ? without(keys, [key]) : keys)),
})
