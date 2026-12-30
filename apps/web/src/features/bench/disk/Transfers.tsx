import { Button, CornerList, Progress, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { useNodes } from "../../../data/node"
import { placeKey } from "../../../data/nodes"
import "./transfers.css"
import { downloadsAtom } from "./download"
import { jobsAtom, spotName, stickerOf, stopCopy } from "./transfer"
import { thingsOf, weightOf } from "./where"

/** All that is on its way, once in the window: what this page has begun and what others have. */
export function Transfers() {
  const { places } = useNodes()
  const jobs = useAtomValue(jobsAtom)
  const downloads = useAtomValue(downloadsAtom)
  const going = places.flatMap((place) =>
    place.view.copies.flatMap((copy) => {
      if (copy.is !== "going" && copy.is !== "waiting") return []
      const to = jobs.find(({ id }) => id === copy.id)?.to ?? spotName({ on: placeKey(place), path: copy.to })
      return [{ place, copy, to }]
    }),
  )
  if (going.length + downloads.length === 0) return null
  return (
    <CornerList data-slot="transfers" role="status">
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
    </CornerList>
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
