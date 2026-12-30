import { Input } from "@veynode/ui"
import { type RefObject, useLayoutEffect, useRef } from "react"

import { nameOf } from "./where"

/** What is written so far for the file `of`, and where in it they are. Its place in a list may be drawn anew meanwhile. */
export type Written = RefObject<{ of: string; to: string; at: number } | undefined>

/** What a file is to be called when this was written for its name. Undefined: it stays as it is. */
export function wantedName(name: string, written: string | undefined) {
  const wanted = written?.trim()
  return wanted === "" || wanted === nameOf(name) ? undefined : wanted
}

/** The name of a file where it stands, to be written anew. `onName`: undefined if it stays as it is. */
export function NameField({
  name,
  written,
  onName,
}: {
  name: string
  written: Written
  onName: (to: string | undefined) => void
}) {
  const isOver = useRef(false)
  const end = (to: string | undefined) => {
    // Return takes the field away, and with it the focus.
    if (isOver.current) return
    isOver.current = true
    onName(wantedName(name, to))
  }
  const field = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (written.current?.of !== name) return
    const { to, at } = written.current
    field.current!.value = to
    field.current!.setSelectionRange(at, at)
  }, [name, written])
  return (
    <Input
      ref={field}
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
      onChange={(e) => {
        written.current = { of: name, to: e.target.value, at: e.target.selectionEnd ?? e.target.value.length }
      }}
      onSelect={({ currentTarget }) => {
        if (written.current?.of === name && currentTarget.value === written.current.to)
          written.current.at = currentTarget.selectionEnd ?? written.current.at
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
