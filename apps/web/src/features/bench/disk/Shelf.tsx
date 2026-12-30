import { Button, Progress, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { useNodes } from "../../../data/node"
import { placeKey } from "../../../data/nodes"
import "./disk.css"
import { downloadsAtom } from "./download"
import { jobsAtom, spotName, stickerOf, stopCopy } from "./transfer"
import { thingsOf, weightOf } from "./where"

/** What is on its way: what was begun in this tab or comes to its folder, and what another page has begun there. */
export function Shelf({ tab, on, path }: { tab: string; on: string | undefined; path?: string }) {
  const { places } = useNodes()
  const jobs = useAtomValue(jobsAtom)
  const downloads = useAtomValue(downloadsAtom).filter((one) => one.tab === tab)
  const going = places.flatMap((place) =>
    place.view.copies
      .filter(({ is }) => is === "going" || is === "waiting")
      .flatMap((copy) => {
        const job = jobs.find(({ id }) => id === copy.id)
        const isOn = placeKey(place) === on
        // Dragged to another tab, the person is in that one now.
        const isHere = job?.tab === undefined ? isOn : job.tab === tab || (isOn && copy.to === path)
        const to = job?.to ?? spotName({ on: placeKey(place), path: copy.to })
        return isHere ? [{ place, copy, to }] : []
      }),
  )
  if (going.length + downloads.length === 0) return null
  return (
    <ul data-slot="disk-shelf" role="status">
      {going.map(({ place, copy: { id, names, moves, bytes, done, is }, to }) => (
        <Line
          key={id}
          says={`${moves ? "Moving" : "Copying"} ${thingsOf(names)}`}
          to={` to ${to}`}
          of={names}
          done={done}
          bytes={bytes > 0 ? bytes : undefined}
          waits={is === "waiting"}
          onStop={() => stopCopy(place.node, id)}
        />
      ))}
      {downloads.map(({ id, paths, done, bytes, stop }) => (
        <Line key={id} says={`Downloading ${thingsOf(paths)}`} of={paths} done={done} bytes={bytes} onStop={stop} />
      ))}
    </ul>
  )
}

type LineProps = {
  says: string
  to?: string
  of: string[]
  done: number
  /** Undefined: nobody knows yet. */
  bytes: number | undefined
  waits?: boolean
  onStop: () => void
}
const Line = ({ says, to = "", of, done, bytes, waits = false, onStop }: LineProps) => (
  <li>
    <Sticker kind={stickerOf(of)} size={28} />
    <div>
      <b>
        {says}
        {to}
      </b>
      <Progress value={bytes ? (100 * done) / bytes : null} aria-label={says} />
      <small>
        {[
          waits && "Waiting for the connection",
          bytes !== undefined ? `${weightOf(done)} of ${weightOf(bytes)}` : !waits && "Looking what there is",
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
    </div>
    <Button variant="ghost" size="sm" onClick={onStop}>
      Cancel
    </Button>
  </li>
)
