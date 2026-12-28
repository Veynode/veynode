import { Button, Checkbox, enterSends, Textarea, toast } from "@veynode/ui"
import { useRef } from "react"

import type { GitStatus } from "../git"
import { takesAll } from "./blocks"
import { ResolveWithAgent } from "./ResolveWithAgent"
import { amendLast, change, commit, stash, useView } from "./store"
import { useRun } from "./use-run"

/** How many files, the message, and what can be done with them. */
export function CommitBar({ status }: { status: GitStatus }) {
  const { message, left, leftBlocks, amend, takesFiles } = useView()
  const [busy, run] = useRun()
  const { files, total } = status.uncommitted
  const chosen = files.filter(({ path }) => !left.has(path)).length
  const all = takesAll({ left, leftBlocks }, status.uncommitted)
  const conflict = files.some(({ kind }) => kind === "conflict")
  // Of a list that was cut, all of it means the rest too.
  const count = all ? total : chosen
  const ready = !busy && !conflict && message.trim() !== "" && (count > 0 || amend !== undefined)
  const putAside = () =>
    stash().then(() =>
      toast.offer(`Stashed ${count} ${count === 1 ? "file" : "files"}`, "Show", () => change({ scope: "stashes" })),
    )

  const form = useRef<HTMLFormElement>(null)
  return (
    <form
      ref={form}
      className="flex flex-col gap-2 p-3 max-md:gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) run(commit())
      }}
    >
      <div className="flex min-h-6 items-center gap-4 pl-3 text-sm max-md:min-h-8">
        {conflict ? (
          <>
            <span>Resolve conflicts to commit</span>
            {/* As after a stash that met other changes: nothing waits here that goes on by itself. */}
            {takesFiles && <ResolveWithAgent variant="secondary" size="xs" className="ml-auto" />}
          </>
        ) : (
          <>
            {total > 0 && (
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={all}
                  indeterminate={!all && chosen > 0}
                  onCheckedChange={(into) =>
                    change({ left: new Set(into ? [] : files.map(({ path }) => path)), leftBlocks: new Map() })
                  }
                />
                <span className="tabular-nums">
                  {count} of {total} {total === 1 ? "file" : "files"}
                </span>
              </label>
            )}
            {status.commit && (
              <label className="flex items-center gap-2">
                <Checkbox checked={amend !== undefined} onCheckedChange={(on) => amendLast(on)} />
                Amend
              </label>
            )}
            {status.commit && !amend && (
              <Button
                variant="ghost"
                size="xs"
                className="ml-auto"
                disabled={busy || count === 0}
                onClick={() => run(putAside())}
              >
                Stash
              </Button>
            )}
          </>
        )}
      </div>
      <div className="flex items-end gap-2">
        <Textarea
          rows={1}
          // As high as the button until there is a second line.
          className="max-h-40 min-h-(--control) min-w-0 flex-1 py-[calc((var(--control)-26px)/2)]"
          placeholder="Commit message"
          aria-label="Commit message"
          value={message}
          onChange={(e) => change({ message: e.target.value })}
          onKeyDown={(e) => {
            const onScreen = matchMedia("(pointer: coarse)").matches && !e.metaKey && !e.ctrlKey
            if (!enterSends(e.nativeEvent, onScreen)) return
            e.preventDefault()
            form.current!.requestSubmit()
          }}
        />
        <Button type="submit" size="lg" className="bg-clip-border" busy={busy} disabled={!ready}>
          {amend ? "Amend" : "Commit"}
        </Button>
      </div>
    </form>
  )
}
