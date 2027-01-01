import { atom, getDefaultStore, useAtomValue } from "jotai"

import { APART, isApart, keepTabs, tabsAtFirst } from "../../data/apart"
import { windowBridge } from "../../data/web"
import { given, heard, isAway, isHere, leaving, type Shares, stayed, taken } from "./shares"

/** What the windows say to each other. `has`: all that a window of its own shows. `takes`: one that shows the rest wants it. */
type Said = { asks: true } | { takes: string } | { from: string; has: readonly string[] }

/** So long a new window has to say that it has its tab. */
const COMING_MS = 10_000

const sharesAtom = atom<Shares>({ mine: isApart ? tabsAtFirst() : undefined, others: new Map() })
const store = getDefaultStore()
const now = () => store.get(sharesAtom)

const id = isApart ? crypto.randomUUID() : ""
const lockOf = (window: string) => `veynode-${APART} ${window}`
const windows = windowBridge() && new BroadcastChannel(`veynode-${APART}`)
const say = (said: Said) => windows?.postMessage(said)

function tell(): void {
  const { mine } = now()
  if (!mine) return
  say({ from: id, has: mine })
  keepTabs(mine)
}

/** Keeps what has become of them, and tells the others if this window has other ones now. */
function keep(next: Shares): void {
  const { mine } = now()
  store.set(sharesAtom, next)
  if (mine?.join() !== next.mine?.join()) tell()
}

if (windows) {
  const known = new Set<string>()
  windows.onmessage = ({ data }: MessageEvent<Said>) => {
    if ("asks" in data) return tell()
    if ("takes" in data) return keep(given(now(), data.takes))
    const { from, has } = data
    keep(heard(now(), from, has))
    if (known.has(from)) return
    known.add(from)
    // That window holds it until it is gone, however it goes. Then its tabs are back among the others.
    void navigator.locks.request(lockOf(from), () => {
      known.delete(from)
      keep(heard(now(), from, []))
    })
  }
  if (isApart)
    void navigator.locks.request(lockOf(id), () => {
      tell()
      return new Promise(() => {})
    })
  say({ asks: true })
}

/** Whether this window shows a tab of Global, by its key. */
export function useIsHere(): (key: string) => boolean {
  const shares = useAtomValue(sharesAtom)
  return (key) => isHere(shares, key)
}

/** The person goes to a tab in this window: another one that has it goes on without it. */
export function takeHere(key: string): void {
  const shares = now()
  if (isHere(shares, key)) return
  if (!shares.mine && isAway(shares, key)) say({ takes: key })
  keep(taken(shares, key))
}

/** A new window is being opened for it. */
export function leaveForWindow(key: string): void {
  keep(leaving(now(), key))
  setTimeout(() => keep(stayed(now(), key)), COMING_MS)
}
