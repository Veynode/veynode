import { Input } from "@veynode/ui"
import { useEffect, useRef, useState } from "react"

/** Asks for the number of a line. `onGo`: undefined when they do not want to go anywhere. */
export function GoToLine({ onGo }: { onGo: (line: number | undefined) => void }) {
  const [text, setText] = useState("")
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => field.current?.focus({ preventScroll: true }), [])
  const line = Number.parseInt(text, 10)
  return (
    <form
      className="absolute top-2 right-3 flex h-10 w-48 items-center rounded-(--corner-panel) bg-popover px-3 shadow-(--shadow-float)"
      onSubmit={(e) => {
        e.preventDefault()
        onGo(line > 0 ? line : undefined)
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return
        e.preventDefault()
        onGo(undefined)
      }}
    >
      <Input
        ref={field}
        data-bare=""
        inputMode="numeric"
        autoComplete="off"
        aria-label="Go to line"
        placeholder="Go to line"
        className="flex-1 border-0 bg-transparent px-1.5 [--control:36px] md:text-sm"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
        onBlur={() => onGo(undefined)}
      />
    </form>
  )
}
