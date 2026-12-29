import { Button, DialogAnswers, Input, useInAlert } from "@veynode/ui"
import { type ReactNode, type RefObject, useState } from "react"

import { useShake } from "./use-shake"

type RenameFormProps = {
  /** What the field is for. */
  label: string
  name: string
  /** What it is called without a name of its own: with it the field may be left empty. */
  usual?: string | undefined
  maxLength: number
  /** So much of the name is selected at first, if not all of it: a file keeps what it ends with. */
  selects?: number
  /** What the button says. */
  action?: string
  busy: boolean
  /** The name was refused. */
  error: Error | null
  onRename: (name: string) => void
  /** It is to be called as it is already. */
  onSame: () => void
  /** At the end of the field, such as what thinks of a name. */
  inField?: (field: RefObject<HTMLInputElement | null>, write: (name: string) => void) => ReactNode
}

/** In a dialog that gives something a name. */
export function RenameForm({
  label,
  name,
  usual,
  maxLength,
  selects,
  action = "Rename",
  busy,
  error,
  onRename,
  onSame,
  inField,
}: RenameFormProps) {
  // Until something is written it is the name there is, which may only come once the page is connected.
  const [written, setWritten] = useState<string>()
  const field = useShake(error)
  const inAlert = useInAlert()
  const next = (written ?? name).trim() || (usual ?? "")
  const rename = (
    <Button type="submit" size="lg" busy={busy} disabled={!next}>
      {action}
    </Button>
  )
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!next || busy) return
        if (next === name) return onSame()
        onRename(next)
      }}
    >
      <div data-keyboard-field="" className="relative">
        <Input
          ref={field}
          autoFocus
          aria-label={label}
          enterKeyHint="done"
          maxLength={maxLength}
          placeholder={usual}
          value={written ?? name}
          onChange={(e) => setWritten(e.target.value)}
          onFocus={(e) =>
            e.target.setSelectionRange(
              0,
              written === undefined && selects && selects > 0 ? selects : e.target.value.length,
            )
          }
          className={inField ? "pr-11" : undefined}
        />
        {inField && <div className="absolute inset-y-0 right-1.5 flex items-center">{inField(field, setWritten)}</div>}
      </div>
      {inAlert ? <DialogAnswers>{rename}</DialogAnswers> : rename}
    </form>
  )
}
