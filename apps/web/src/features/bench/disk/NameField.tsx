import { Input } from "@veynode/ui"
import { useRef } from "react"

import { nameOf } from "./where"

/** The name of a file where it stands, to be written anew. `onName`: undefined if it stays as it is. */
export function NameField({ name, onName }: { name: string; onName: (to: string | undefined) => void }) {
  const isOver = useRef(false)
  const end = (to: string | undefined) => {
    // Return takes the field away, and with it the focus.
    if (isOver.current) return
    isOver.current = true
    const wanted = to?.trim()
    onName(wanted === "" || wanted === nameOf(name) ? undefined : wanted)
  }
  return (
    <Input
      data-part="naming"
      aria-label="Name"
      autoFocus
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      maxLength={255}
      defaultValue={nameOf(name)}
      onFocus={({ target }) => {
        // What it ends with mostly stays.
        const ending = target.value.lastIndexOf(".")
        target.setSelectionRange(0, ending > 0 ? ending : target.value.length)
      }}
      onBlur={(e) => end(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === "Enter") end(e.currentTarget.value)
        if (e.key === "Escape") end(undefined)
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    />
  )
}
