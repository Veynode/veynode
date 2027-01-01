import type { DiskEntry } from "@veynode/protocol"
import { type PointerEvent, type ReactNode, useRef } from "react"

import type { Mark } from "../files/tree"
import { isOnFile } from "./band"
import type { Chosen, How } from "./chosen"
import { dropsAt } from "./held"
import type { Written } from "./NameField"
import { childOf, type Spot } from "./where"

/** What the person can do with what is in a folder, however it is shown. */
export type Hands = {
  /** What the ids of its items begin with. */
  label: string
  /** Where the folder was scrolled to is kept by this. */
  keptAs: string
  folder: Spot
  chosen: Chosen
  selected: ReadonlySet<string>
  /** How its files are against the last commit, by their paths. */
  marks: ReadonlyMap<string, Mark>
  /** What Git does not keep, by its path. */
  ignored: ReadonlySet<string>
  /** A tap chooses one more, as others are chosen already. */
  isPicking: boolean
  /** They lie in a strip under the one that is seen large: a tap shows another one there, and only the next opens it. */
  isStrip: boolean
  onChoose: (name: string, how: How) => void
  /** `isBeside`: in a tab of its own. `byTouch`: a finger has no other way to only look at it. */
  onOpen: (name: string, isBeside?: boolean, byTouch?: boolean) => void
  /** Shows what is in a folder under it, or not any more. `isDeep`: and in all folders in there. Undefined: it is not that kind of view. */
  onUnfold?: ((name: string, isDeep: boolean) => void) | undefined
  /** What is being called something else. `to`: that is what it is called, though the list does not say so yet. */
  naming?: { name: string; to?: string | undefined } | undefined
  /** The person wants to write another name for it. Undefined: not in its place. */
  onRename?: ((name: string) => void) | undefined
  /** So far. */
  written: Written
  /** They did, or left it as it is. */
  onName: (to: string | undefined) => void
  /** Undefined: nothing is dragged here. */
  onHold: ((e: PointerEvent<HTMLElement>, entry: DiskEntry) => void) | undefined
  /** A press anywhere in the folder, which may pull a band over what is to be chosen. */
  onBand: ((e: PointerEvent<HTMLElement>) => void) | undefined
  /** A press on the circle of one, which may be drawn on over others. */
  onSweep: (e: PointerEvent<HTMLElement>, name: string) => void
}

/** So long after a click on a name it was not the first of two, but is to be written anew, as in the Finder. */
const RENAMES_MS = 500

/** What a view can do for the keys. `across`: so many are in a row, if not one. */
export type ViewHandle = { scrollTo: (name: string) => void; across?: number }

export const idOf = ({ label }: Pick<Hands, "label">, name: string): string => `${label} ${name}`

/** One file or folder, with its presses. `isOption`: no list around it says that it can be chosen. */
export function Item({
  entry,
  hands,
  isOption = false,
  children,
}: {
  entry: DiskEntry
  hands: Hands
  isOption?: boolean
  children: ReactNode
}) {
  const { name, folder: isFolder } = entry
  const { folder, chosen, isPicking, isStrip, onChoose, onOpen, onHold, onSweep, onRename } = hands
  /** A click does not say everywhere what it was made with. */
  const byMouse = useRef(true)
  /** It was the only one chosen when its name was pressed. */
  const wasPicked = useRef(false)
  return (
    <div
      {...(isOption && { id: idOf(hands, name), role: "option", "aria-selected": hands.selected.has(name) })}
      data-name={name}
      data-in={folder.path}
      title={name}
      {...(isFolder && dropsAt({ on: folder.on, path: childOf(folder.path, name) }, "row", "dblclick"))}
      onPointerDown={(e) => {
        byMouse.current = e.pointerType === "mouse"
        const isPlain = !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey
        wasPicked.current =
          byMouse.current &&
          isPlain &&
          chosen.names.length === 1 &&
          chosen.names[0] === name &&
          e.currentTarget.closest("[data-part=rows]") === document.activeElement &&
          isOnFile(e, e.currentTarget, "name")
        if ((e.target as Element).closest("[data-pick]")) onSweep(e, name)
        else onHold?.(e, entry)
      }}
      onClick={(e) => {
        if (byMouse.current && onHold) {
          if (wasPicked.current && onRename && e.detail === 1) soon(() => onRename(name))
          return onChoose(name, e.shiftKey ? "through" : e.metaKey || e.ctrlKey ? "too" : "only")
        }
        if (isStrip && (chosen.names.length !== 1 || chosen.names[0] !== name)) return onChoose(name, "only")
        if (isPicking && !isStrip && chosen.names.length > 0) return onChoose(name, "too")
        onOpen(name, false, true)
      }}
      // Held over a folder this comes by itself, whatever it is held with.
      onDoubleClick={(e) => {
        // The second of two taps has opened it.
        if (isStrip && !byMouse.current && e.nativeEvent.isTrusted) return
        onOpen(name, e.metaKey || e.ctrlKey)
      }}
    >
      {children}
    </div>
  )
}

/** After a while in which the person does nothing else. */
function soon(act: () => void): void {
  const forget = () => {
    clearTimeout(timer)
    for (const event of ["pointerdown", "keydown", "wheel"])
      window.removeEventListener(event, forget, { capture: true })
  }
  const timer = setTimeout(() => {
    forget()
    act()
  }, RENAMES_MS)
  for (const event of ["pointerdown", "keydown", "wheel"]) window.addEventListener(event, forget, { capture: true })
}
