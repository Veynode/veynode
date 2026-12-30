import { type Samples, VirtualList, type VirtualListPosition, type VirtualListProps } from "@veynode/virtual-list"
import { useState } from "react"

/**
 * How files and folders were left: a tab is only there while it is in front. All of it lasts as long as this page does,
 * by an id that a component keeps for as long as it is there.
 */
const lists = new Map<string, VirtualListPosition | undefined>()
const choices = new Map<string, unknown>()

/** How far along the strip of a gallery was, in px. */
export const strips = new Map<string, number>()

/** Whether this list was scrolled before, be it back to its start. */
export const wasScrolled = (id: string): boolean => lists.has(id)

type Key = VirtualListPosition["key"]

/** Next time this list opens with that row in view, a little under its top. */
export const openListAt = (id: string, key: Key): void => void lists.set(id, { key, top: 80 })

type KeptListProps<T, S extends Samples> = VirtualListProps<T, S> & {
  keptAs: string
  /** The row that has now what this one began with, if that may be another. */
  rowOf?: (key: Key) => Key | undefined
}

/** A list that opens where it was left. */
export function KeptList<T extends { readonly id: Key }, S extends Samples = {}>({
  keptAs,
  rowOf,
  ...props
}: KeptListProps<T, S>) {
  const [opensAt] = useState(() => {
    const at = lists.get(keptAs)
    const key = at && rowOf ? rowOf(at.key) : at?.key
    return at && key !== undefined ? { ...at, key } : undefined
  })
  return <VirtualList {...props} defaultPosition={opensAt} onPositionChange={(at) => lists.set(keptAs, at)} />
}

/** A `useState` that is still there when the file is opened again. */
export function useKept<T>(id: string, first: T): [T, (to: T) => void] {
  const [now, setNow] = useState(() => (choices.has(id) ? (choices.get(id) as T) : first))
  const change = (to: T) => {
    choices.set(id, to)
    setNow(to)
  }
  return [now, change]
}
