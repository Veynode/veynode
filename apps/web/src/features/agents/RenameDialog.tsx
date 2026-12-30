import { useMutation } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogHeader, DialogTitle } from "@veynode/ui"

import { usePlace } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { later } from "../../shell/later"
import { RenameForm } from "../../shell/RenameForm"
import { useSessionOf } from "../../shell/use-session-of"

/** Not waited for: a phone opens its keyboard only for the tap that opened the dialog, so the field is there at once. */
const SuggestTitle = later(async () => (await import("./SuggestTitle")).SuggestTitle, null)

/** Gives a session another title. */
export const RenameDialog: OverlayComponent = ({ overlay, close }) => {
  const { session, missing } = useSessionOf(overlay)
  const { node: there } = usePlace(session?.id ?? "")
  const renaming = useMutation({
    ...nodeMutation("session/rename", there),
    onSuccess: close,
  })
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {session
            ? session.onlyTabs
              ? "Rename session"
              : session.agent === undefined
                ? "Rename terminal"
                : "Rename chat"
            : missing}
        </DialogTitle>
      </DialogHeader>
      {session && (
        <RenameForm
          label="Title"
          name={session.title}
          maxLength={200}
          busy={renaming.isPending}
          error={renaming.error}
          onRename={(title) => renaming.mutate({ sessionId: session.id, title })}
          onSame={close}
          inField={(field, write) => <SuggestTitle session={session} field={field} onTitle={write} />}
        />
      )}
    </>
  )
}
