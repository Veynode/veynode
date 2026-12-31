import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { usePlace } from "../../../data/node"
import { Missing } from "../../../shell/Missing"
import { tell } from "../../../shell/tell"
import { endEditing, stoppingAtom } from "./use-editing"

/** Confirm the effects of replacing a prompt before cutting the log. */
export const EditStopsDialog: OverlayComponent = ({ overlay, close }) => {
  const asked = useAtomValue(stoppingAtom)
  const { node: there } = usePlace(overlay.param ?? "")
  if (!asked || asked.sessionId !== overlay.param) return <Missing>This message is not waiting any more.</Missing>
  const { sessionId, seq, prompt, titles, preview } = asked
  const canRestore = !!preview?.files.length
  const send = (restore?: string) => {
    close()
    void there.edit(sessionId, seq, prompt, titles.length > 0, restore).then(() => endEditing(sessionId), tell)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {canRestore
            ? "Restore files before sending?"
            : preview
              ? "Keep files and send?"
              : "Stop what runs in the background?"}
        </DialogTitle>
        <DialogDescription className="wrap-anywhere">
          {titles.length > 0 && (
            <>Sending the changed message stops {titles.map((title) => `“${title}”`).join(", ")}. </>
          )}
          {canRestore &&
            "Only the files listed below will change. This includes any edits you made during those turns."}
          {preview?.skipped?.length ? (
            <>
              {" "}
              File history excludes {preview.skipped.slice(0, 3).join(", ")}
              {preview.omitted
                ? " and other paths"
                : preview.skipped.length > 3
                  ? ` and ${preview.skipped.length - 3} more`
                  : ""}
              . These files will stay as they are.
            </>
          ) : null}
        </DialogDescription>
      </DialogHeader>
      {preview && canRestore && (
        <ul className="max-h-[30dvh] overflow-y-auto text-sm">
          {preview.files.map(({ path, remove }) => (
            <li key={path} className="wrap-anywhere">
              {remove ? "Remove" : "Restore"} <code>{path}</code>
            </li>
          ))}
        </ul>
      )}
      <DialogAnswers>
        <Button size="lg" onClick={() => send()}>
          {preview ? "Keep files and send" : "Stop and send"}
        </Button>
        {preview && canRestore && (
          <Button className="col-span-2" variant="outline" size="lg" onClick={() => send(preview.id)}>
            Restore and send
          </Button>
        )}
      </DialogAnswers>
    </>
  )
}
