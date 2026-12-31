import { useLayoutEffect, useRef } from "react"

import { Ansi } from "./ansi"
import { CopyPanel } from "./copy-panel"
import { HOLD_ROOM } from "./hold-room"

export type TerminalProps = {
  /** The command that was run, drawn above its output. */
  command?: string | undefined
  /** What it printed; ANSI colours are drawn. */
  output: string
  /** Its name, shown over it with the button to copy. */
  heading?: string | undefined
  /** While it runs the end stays in view until the reader scrolls up. */
  streaming?: boolean | undefined
  /** The command stays in one line and ends in … where there is no room: to copy, not to read. It is copied whole. */
  oneLine?: boolean | undefined
}

/** AI Elements' Terminal, flat like our diffs: a command and what it printed, to read and to copy. */
export function Terminal({ command, output, heading, streaming = false, oneLine = false }: TerminalProps) {
  const screen = useRef<HTMLDivElement>(null)
  const bottom = useRef(0)
  useLayoutEffect(() => {
    const el = screen.current
    if (!el) return
    if (!streaming) {
      bottom.current = 0
      if (el.style.minHeight) {
        if (el.scrollHeight === el.clientHeight) el.dispatchEvent(new Event(HOLD_ROOM, { bubbles: true }))
        el.style.minHeight = ""
      }
      return
    }
    const follows = bottom.current - el.scrollTop <= 4
    // A command can rewrite its output. Keep the largest height it used in the capped panel.
    const height = el.clientHeight
    if (height <= 320 && el.style.minHeight !== height + "px") el.style.minHeight = height + "px"
    bottom.current = el.scrollHeight - height
    if (follows) el.scrollTop = el.scrollHeight
  }, [output, streaming])
  return (
    <CopyPanel slot="terminal" heading={heading} content={output || command || ""} className="group/terminal relative">
      <div ref={screen} data-slot="terminal-screen" role="group" aria-label="Terminal output">
        {command && (
          <pre data-slot="terminal-command" data-one-line={oneLine || undefined}>
            <span aria-hidden="true">$ </span>
            {command}
          </pre>
        )}
        {output && (
          <pre>
            <Ansi>{output.trimEnd()}</Ansi>
          </pre>
        )}
      </div>
    </CopyPanel>
  )
}
