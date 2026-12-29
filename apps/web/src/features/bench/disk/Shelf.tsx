import { Button, Progress, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { useNodes } from "../../../data/node"
import { placeKey } from "../../../data/nodes"
import "./disk.css"
import { jobsAtom, spotName, stickerOf, stopCopy } from "./transfer"
import { thingsOf, weightOf } from "./where"

/** What is on its way: what was begun in this tab, and what comes to the computer in it by another page. */
export function Shelf({ tab, on }: { tab: string; on: string | undefined }) {
  const { places } = useNodes()
  const jobs = useAtomValue(jobsAtom)
  const going = places.flatMap((place) =>
    place.view.copies
      .filter(({ is }) => is === "going" || is === "waiting")
      .flatMap((copy) => {
        const job = jobs.find(({ id }) => id === copy.id)
        const isHere = job ? job.tab === tab : placeKey(place) === on
        const to = job?.to ?? spotName({ on: placeKey(place), path: copy.to })
        return isHere ? [{ place, copy, to }] : []
      }),
  )
  if (going.length === 0) return null
  return (
    <ul data-slot="disk-shelf" role="status">
      {going.map(({ place, copy: { id, names, bytes, done, is }, to }) => (
        <li key={id}>
          <Sticker kind={stickerOf(names)} size={28} />
          <div>
            <b>
              Copying {thingsOf(names)} to {to}
            </b>
            <Progress value={bytes > 0 ? (100 * done) / bytes : null} aria-label={`Copying ${thingsOf(names)}`} />
            <small>
              {is === "waiting"
                ? "Waiting for the connection"
                : bytes > 0
                  ? `${weightOf(done)} of ${weightOf(bytes)}`
                  : "Looking what there is"}
            </small>
          </div>
          <Button variant="ghost" size="sm" onClick={() => stopCopy(place.node, id)}>
            Cancel
          </Button>
        </li>
      ))}
    </ul>
  )
}
