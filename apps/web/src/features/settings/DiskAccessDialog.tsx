import { useMutation, useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { KEPT_FOLDERS_SINCE } from "@veynode/protocol"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { diskQuery, restartForDisk } from "../../shell/disk-access"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"
import { ShowScreen } from "../bench/ShowScreen"

/** Whether the agents and terminals of a Mac get at every file, so that macOS does not ask for one folder after the other. */
export const DiskAccessDialog: OverlayComponent = ({ overlay }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  return place ? <OfMac place={place} /> : <Missing>{missing}</Missing>
}

function OfMac({ place }: { place: Place }) {
  // The person does it in another program, maybe on another computer.
  const { data: access } = useQuery({
    ...diskQuery(place),
    refetchInterval: ({ state }) => (state.data?.state === "allowed" ? false : 2000),
  })
  const open = useMutation(nodeMutation("disk/settings", place.node))
  const restart = useMutation(restartForDisk)
  const canRestart = place.view.status === "online" && place.view.protocol >= KEPT_FOLDERS_SINCE
  return (
    <>
      <DialogHeader>
        <DialogTitle className="line-clamp-2 wrap-anywhere">Full Disk Access on {place.name}</DialogTitle>
        <DialogDescription>
          You can do without it: macOS asks once for each place, such as your documents or an external disk. With it,
          every agent there can read all your files, your mail and messages too.
        </DialogDescription>
      </DialogHeader>
      {access?.state === "missing" && (
        <DialogAnswers>
          <ShowScreen place={place} size="lg" />
          <Button size="lg" busy={open.isPending} onClick={() => open.mutate({})}>
            Open settings
          </Button>
        </DialogAnswers>
      )}
      {access?.state === "restart" && (
        <>
          <p className="text-sm">
            It is on once Veynode there starts again{canRestart ? ". Chats and terminals go on." : ": vn restart"}
          </p>
          {canRestart && (
            <DialogAnswers>
              <Button size="lg" busy={restart.isPending} onClick={() => restart.mutate(place)}>
                Restart Veynode
              </Button>
            </DialogAnswers>
          )}
        </>
      )}
      {access?.state === "allowed" && (
        <p className="text-sm">It is on. Turn it off there in System Settings, Privacy &amp; Security.</p>
      )}
    </>
  )
}
