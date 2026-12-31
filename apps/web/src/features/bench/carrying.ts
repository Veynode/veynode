import { canSend } from "@veynode/protocol"
import { atom, getDefaultStore } from "jotai"

import { nodes } from "../../data/node"
import { windowBridge } from "../../data/web"
import { connected } from "../../shell/connected"
import { type Drop, dropAt, type Held, isIn, type Point } from "./carry"

export type Carried =
  | { held: Held; drop: Drop | undefined; isLanding?: false }
  | { held: Held; drop: Drop; isLanding: true }
/** The tab that is held outside its strip or its row. `CarriedTab` draws it. */
export const carriedAtom = atom<Carried | undefined>(undefined)
const store = getDefaultStore()

const at: Point = { x: 0, y: 0 }
let ghost: HTMLElement | null = null
/** The picture of the tab under the pointer, which follows without anything being drawn again. */
export function setGhost(element: HTMLElement | null): void {
  ghost = element
  follow()
}
const follow = () => {
  if (ghost) ghost.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`
}

/** Beside the window there are rows too, those a list has scrolled away: nothing is there to take it. */
const dropOf = (held: Held): Drop | undefined =>
  isIn(at, { left: 0, top: 0, width: innerWidth, height: innerHeight }) ? dropAt(held, at) : undefined

/** Another window hears of a tab that is held here. A blank one is only this window's. */
const isForOthers = (held: Held) => !held.isAfar && canSend(held.tab)

/** It is held here now. */
export function carry(held: Held, { x, y }: Point): void {
  Object.assign(at, { x, y })
  follow()
  if (isForOthers(held)) windowBridge()?.carryTab?.(held)
  const last = store.get(carriedAtom)
  const drop = dropOf(held)
  const isSame = last?.held.tab.id === held.tab.id && last.drop?.key === drop?.key && !last.isLanding
  if (!isSame) store.set(carriedAtom, { held, drop })
}

/** It is held no more, and nothing comes of it. */
export function putBack(): void {
  // Of one from afar its own window tells.
  if (!store.get(carriedAtom)?.held.isAfar) windowBridge()?.carryTab?.(undefined)
  store.set(carriedAtom, undefined)
}

type TearOff = (held: Held, leave: (() => void) | undefined) => void
let tearOff: TearOff | undefined
/** `CarriedTab` says what becomes of a tab that is let go beside all windows. */
export const onTornOff = (open: TearOff): void => void (tearOff = open)

/** The webview that this window has for a tab, whose page another window goes on with. */
const pageIn = (tabId: string): number | undefined =>
  (document.getElementById(tabId) as { getWebContentsId?: () => number } | null)?.getWebContentsId?.()

/** It is let go. `leave`: what its session does before it goes. False: there is no place for it here. */
export function land(leave?: () => void): boolean {
  const { held } = store.get(carriedAtom) ?? {}
  // As the window is now.
  const drop = held && dropOf(held)
  if (!drop || !connected(nodes.of(held.sessionId).node)) {
    // It may be another window that takes it, or a new one. Until that says so, it is back where it was.
    if (held && isForOthers(held))
      void windowBridge()
        ?.dropTab?.({ ...held, page: pageIn(held.tab.id) })
        .then(({ leaves, isOut }) => {
          if (isOut) tearOff?.(held, leave)
          else if (leaves) leave?.()
        })
    putBack()
    return false
  }
  if (drop.leaves) leave?.()
  drop.land()
  // The drag has ended here, and the other windows hold nothing of it.
  if (isForOthers(held)) windowBridge()?.carryTab?.(undefined)
  store.set(carriedAtom, { held, drop, isLanding: true })
  return true
}
