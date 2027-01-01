import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import type { Trashed } from "@veynode/protocol"
import {
  Button,
  DialogAnswers,
  DialogDescription,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  fileSticker,
  Spinner,
  Sticker,
  whenOf,
} from "@veynode/ui"
import { useState } from "react"

import { usePlaces } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { Missing } from "../../../shell/Missing"
import { tell } from "../../../shell/tell"
import { usePlaceOf } from "../../../shell/use-place-of"
import { placesQuery, trashQuery } from "./queries"
import { cannotUndo, putBack } from "./transfer"
import { nameOf, weightOf } from "./where"
import "./disk.css"

/**
 * Asks before the Trash of a computer is emptied. Where the system has no folder that could be shown as the Trash, it
 * also lists what is in it, each of which goes back from here.
 */
export const DiskTrashDialog: OverlayComponent = ({ overlay, close }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  usePlaces()
  return place ? <TrashOf place={place} param={overlay.param} close={close} /> : <Missing>{missing}</Missing>
}

function TrashOf({ place, param, close }: { place: Place; param: string | undefined; close: () => void }) {
  const navigator = useAppNavigator()
  const client = useQueryClient()
  const { data, error } = useQuery(trashQuery(place))
  const places = useQuery(placesQuery(place))
  const isListed = places.data !== undefined && places.data.trash === undefined
  const [wanted, setSure] = useState(false)
  // Where the folder shows what is in it, only the question is left.
  const isSure = wanted || !isListed
  const settled = () => client.invalidateQueries(trashQuery(place))
  const restore = useMutation({
    mutationFn: (one: Trashed) => putBack(place, [one]),
    onError: tell,
    onSettled: settled,
  })
  const empty = useMutation({
    mutationFn: async () => {
      await place.node.request("disk/empty_trash", {})
      // What was thrown away before cannot come back now.
      cannotUndo()
      if (!isListed) close()
    },
    onError: tell,
    onSettled: () => {
      setSure(false)
      return settled()
    },
  })
  const items = data?.items ?? []
  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate">Trash on {place.name}</DialogTitle>
        {isSure && (
          <DialogDescription>
            {data?.more ? "All that is in it" : items.length === 1 ? "1 item" : `All ${items.length} items`} will be
            deleted for good. This cannot be undone.
          </DialogDescription>
        )}
      </DialogHeader>
      {error && <p className="text-muted-foreground">{error.message}</p>}
      {!data && !error && <Spinner className="mx-auto" />}
      {data?.closed && (
        <>
          <p className="text-sm">macOS shows the Trash only to programs with Full Disk Access.</p>
          <DialogAnswers>
            <Button size="lg" onClick={() => navigator.openOverlay("disk-access", { param, replace: true })}>
              Allow it
            </Button>
          </DialogAnswers>
        </>
      )}
      {data && !data.closed && items.length === 0 && <p className="text-muted-foreground">The Trash is empty.</p>}
      {items.length > 0 && !isSure && (
        <DialogScroll>
          <ul data-slot="disk-trash">
            {items.map((one) => (
              <li key={one.at}>
                <Sticker kind={one.folder ? "folder" : fileSticker(one.name)} size={28} />
                <div>
                  <span>{one.name}</span>
                  <small>
                    {[
                      one.from === undefined ? "Not known where from" : `From ${nameOf(one.from) || one.from}`,
                      whenOf(one.deleted),
                      one.bytes !== undefined && weightOf(one.bytes),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                {one.from !== undefined && (
                  <Button
                    variant="ghost"
                    size="sm"
                    busy={restore.isPending && restore.variables.at === one.at}
                    onClick={() => restore.mutate(one)}
                  >
                    Put back
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </DialogScroll>
      )}
      {items.length > 0 && (
        <DialogAnswers>
          {isSure ? (
            <Button size="lg" variant="destructive" busy={empty.isPending} onClick={() => empty.mutate()}>
              Delete for good
            </Button>
          ) : (
            <Button size="lg" variant="outline" onClick={() => setSure(true)}>
              Empty Trash…
            </Button>
          )}
        </DialogAnswers>
      )}
    </>
  )
}
