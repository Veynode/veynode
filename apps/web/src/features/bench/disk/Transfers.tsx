import type { DiskCopy } from "@veynode/protocol"
import { Button, CornerList, Progress, Sticker, type StickerKind } from "@veynode/ui"
import { atom, useAtom, useAtomValue } from "jotai"
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { useNodes } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { useOpenTab } from "../use-tabs"
import "./transfers.css"
import { downloadsAtom } from "./download"
import { carded, dismiss, type Finished, finishedAtom } from "./finished"
import { leftOf, paceOf, type Sample, sampled } from "./pace"
import { jobsAtom, stickerOf, stopCopy, whereName } from "./transfer"
import { thingsOf, weightOf } from "./where"

/** The person has put it aside: then only a small round of it is there. */
const smallAtom = atom(false)

type Going = {
  id: string
  says: string
  detail?: string
  sticker: StickerKind
  done: number
  /** Undefined: nobody knows yet. */
  bytes: number | undefined
  found?: number | undefined
  waits?: boolean
  onStop: () => void
}

const goingOf = (place: Place, copy: DiskCopy, to: string): Going => ({
  id: copy.id,
  says: `${copy.moves ? "Moving" : "Copying"} ${thingsOf(copy.names)}`,
  detail: `to ${to}`,
  sticker: copy.folder ? "folder" : stickerOf(copy.names),
  done: copy.done,
  bytes: copy.bytes > 0 ? copy.bytes : undefined,
  found: copy.found,
  waits: copy.is === "waiting",
  onStop: () => stopCopy(place.node, copy.id),
})

/** All that is on its way, once in the window: what this page has begun and what others have. */
export function Transfers() {
  const { places } = useNodes()
  const jobs = useAtomValue(jobsAtom)
  const downloads = useAtomValue(downloadsAtom)
  const finished = useAtomValue(finishedAtom)
  const [isSmall, setSmall] = useAtom(smallAtom)
  const copies = places.flatMap((place) =>
    place.view.copies.flatMap((copy) => {
      if (copy.is !== "going" && copy.is !== "waiting") return []
      const to = jobs.find(({ id }) => id === copy.id)?.to ?? whereName({ on: placeKey(place), path: copy.to })
      return [goingOf(place, copy, to)]
    }),
  )
  const going: Going[] = [
    ...copies,
    ...downloads.map(({ id, paths, done, bytes, stop }) => ({
      id,
      says: `Downloading ${thingsOf(paths)}`,
      sticker: stickerOf(paths),
      done,
      bytes,
      onStop: stop,
    })),
  ]
  const ids = going.map(({ id }) => id).join()
  useEffect(() => ids.split(",").forEach((id) => id && carded.add(id)), [ids])
  if (going.length + finished.length === 0) return null
  if (isSmall) return <Small going={going} onOpen={() => setSmall(false)} />
  return (
    <CornerList data-slot="transfers" aria-label="Transfers">
      <li data-part="head">
        <span>{going.length > 0 ? `${going.length} on the way` : "Done"}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Make small" onClick={() => setSmall(true)}>
          <ChevronDownIcon />
        </Button>
      </li>
      {going.map((one) => (
        <Line key={one.id} {...one} />
      ))}
      {finished.map((one) => (
        <Done key={one.id} {...one} />
      ))}
    </CornerList>
  )
}

/** A ring that fills, in the corner, so that it covers hardly anything. */
function Small({ going, onOpen }: { going: Going[]; onOpen: () => void }) {
  const known = going.filter((one) => one.bytes !== undefined)
  const bytes = known.reduce((sum, one) => sum + one.bytes!, 0)
  const share = bytes > 0 ? known.reduce((sum, one) => sum + one.done, 0) / bytes : 0
  const says = going.length === 0 ? "Transfers are done" : `${going.length} on the way, ${Math.round(100 * share)}%`
  return (
    <CornerList data-slot="transfers" data-small="">
      <li>
        <button type="button" aria-label={says} title={says} onClick={onOpen}>
          {going.length === 0 ? (
            <CheckIcon aria-hidden />
          ) : (
            <svg viewBox="0 0 36 36" aria-hidden>
              <circle cx="18" cy="18" r="15" />
              <circle cx="18" cy="18" r="15" pathLength="1" strokeDasharray={`${share} 1`} />
              <text x="18" y="18">
                {going.length}
              </text>
            </svg>
          )}
        </button>
      </li>
    </CornerList>
  )
}

/** How fast it goes and how long it takes yet, from how far it was told to be. */
function usePace(done: number, bytes: number | undefined) {
  const [samples, setSamples] = useState<Sample[]>([])
  useEffect(() => setSamples((before) => sampled(before, { at: Date.now(), done })), [done])
  return bytes === undefined ? undefined : paceOf(samples, bytes)
}

function Line({ says, detail, sticker, done, bytes, found, waits = false, onStop }: Going) {
  const pace = usePace(done, bytes)
  const looking = found ? `Found ${found.toLocaleString("en")} files` : "Looking what there is"
  const far =
    bytes === undefined
      ? !waits && looking
      : [
          `${weightOf(done)} of ${weightOf(bytes)}`,
          !waits && pace && `${weightOf(pace.perSecond)}/s`,
          !waits && pace && leftOf(pace.left),
        ]
          .filter(Boolean)
          .join(" · ")
  return (
    <li>
      <Sticker kind={sticker} size={28} />
      <div>
        <b>{says}</b>
        {detail && <small>{detail}</small>}
        <Progress value={bytes ? (100 * done) / bytes : null} aria-label={says} />
        <small>{[waits && "Waiting for the connection", far].filter(Boolean).join(" · ")}</small>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Cancel" title="Cancel" onClick={onStop}>
        <XIcon />
      </Button>
    </li>
  )
}

function Done({ id, says, detail, sticker, show, undo }: Finished) {
  return (
    <li>
      <Sticker kind={sticker} size={28} />
      <div>
        <b>{says}</b>
        {detail && <small>{detail}</small>}
      </div>
      {undo && (
        <Button variant="ghost" size="sm" onClick={undo}>
          Undo
        </Button>
      )}
      {show && <Show spot={show} id={id} />}
      <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => dismiss(id)}>
        <XIcon />
      </Button>
    </li>
  )
}

/** Opens the folder in a tab of the page of Tabs. */
function Show({ spot, id }: { spot: { on: string; path: string }; id: string }) {
  const { places } = useNodes()
  const here = places.find(({ isHere }) => isHere) ?? places[0]
  const there = places.find((one) => placeKey(one) === spot.on)
  const open = useOpenTab(here?.view.global?.session.id ?? "")
  if (!there || !here?.view.global) return null
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        open({ kind: "disk", path: spot.path, ...(there !== here && { of: there.device }) })
        dismiss(id)
      }}
    >
      Show
    </Button>
  )
}
