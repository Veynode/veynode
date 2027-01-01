import type { DiskCopy } from "@veynode/protocol"
import { Button, CornerList, Progress, Sticker, type StickerKind } from "@veynode/ui"
import { atom, useAtom, useAtomValue } from "jotai"
import { CheckIcon, ChevronDownIcon, FolderOpenIcon, Undo2Icon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { nodes, useOfNodes, usePlaces } from "../../../data/node"
import { type LivePlace, type Place, placeKey } from "../../../data/nodes"
import { paramOf } from "../../../shell/tab-param"
import { tell } from "../../../shell/tell"
import { useBringTab } from "../use-tabs"
import "./transfers.css"
import { seek } from "./chosen"
import { downloadsAtom } from "./download"
import { carded, dismiss, type Finished, finishedAtom, STAYS_MS } from "./finished"
import { leftOf, paceOf, type Sample, sampled } from "./pace"
import { jobsAtom, stickerOf, stopCopy, whereName } from "./transfer"
import { type Spot, thingsOf, weightOf } from "./where"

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

type Copying = { place: Place; copy: DiskCopy }

const copiesOn = (places: LivePlace[]): Copying[] =>
  places.flatMap((place) =>
    place.view.copies.filter(({ is }) => is === "going" || is === "waiting").map((copy) => ({ place, copy })),
  )
const sameCopies = (a: Copying[], b: Copying[]) =>
  a.length === b.length && a.every(({ place, copy }, i) => copy === b[i]!.copy && place.node === b[i]!.place.node)

/** All that is on its way, once in the window: what this page has begun and what others have. */
export function Transfers() {
  const moving = useOfNodes(() => copiesOn(nodes.view().live), sameCopies)
  const jobs = useAtomValue(jobsAtom)
  const downloads = useAtomValue(downloadsAtom)
  const finished = useAtomValue(finishedAtom)
  const [isSmall, setSmall] = useAtom(smallAtom)
  // While the pointer is on the card nothing goes from under it.
  const [isHeld, setHeld] = useState(false)
  const copies = moving.map(({ place, copy }) => {
    const to = jobs.find(({ id }) => id === copy.id)?.to ?? whereName({ on: placeKey(place), path: copy.to })
    return goingOf(place, copy, to)
  })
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
  // A card that goes away says nothing of the pointer leaving it.
  if (isHeld && (isSmall || going.length + finished.length === 0)) setHeld(false)
  if (going.length + finished.length === 0) return null
  return (
    <>
      {finished.map(({ id }) => (
        <Expires key={id} id={id} isHeld={isHeld} />
      ))}
      {isSmall ? (
        <Small going={going} onOpen={() => setSmall(false)} />
      ) : (
        <CornerList
          data-slot="transfers"
          aria-label="Transfers"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >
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
      )}
    </>
  )
}

/** Takes a line that has ended away after a while, which begins anew once it is let go of. */
function Expires({ id, isHeld }: { id: string; isHeld: boolean }) {
  useEffect(() => {
    if (isHeld) return
    const timer = setTimeout(() => dismiss(id), STAYS_MS)
    return () => clearTimeout(timer)
  }, [id, isHeld])
  return null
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
  const status = [waits && "Waiting for the connection", far, detail].filter(Boolean).join(" · ")
  return (
    <li>
      <Sticker kind={sticker} size={28} />
      <div>
        <b title={says}>{says}</b>
        <small title={status}>{status}</small>
        <Progress value={bytes ? (100 * done) / bytes : null} aria-label={says} />
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Cancel" title="Cancel" onClick={onStop}>
        <XIcon />
      </Button>
    </li>
  )
}

function Done({ id, says, detail, sticker, show, names, undo }: Finished) {
  return (
    <li>
      <Sticker kind={sticker} size={28} />
      <div>
        <b title={says}>{says}</b>
        {detail && <small title={detail}>{detail}</small>}
      </div>
      {(undo || show) && (
        <span data-part="does">
          {undo && (
            <Button variant="outline" size="icon-sm" aria-label="Undo" title="Undo" onClick={undo}>
              <Undo2Icon />
            </Button>
          )}
          {show && <Show spot={show} names={names} id={id} />}
        </span>
      )}
      <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => dismiss(id)}>
        <XIcon />
      </Button>
    </li>
  )
}

/** Opens the folder in a tab of the page of Tabs, the one that has it already or a new one, with what is new chosen. */
function Show({ spot, names, id }: { spot: Spot; names: string[] | undefined; id: string }) {
  const places = usePlaces()
  const here = places.find(({ isHere }) => isHere) ?? places[0]
  const there = places.find((one) => placeKey(one) === spot.on)
  const global = here?.view.global
  const bring = useBringTab(global?.session.id ?? "")
  if (!here || !there || !global) return null
  const show = async () => {
    const sessionId = global.session.id
    const of = there === here ? undefined : there.device
    const go = bring()
    const tab =
      global.bench.tabs.find((one) => one.kind === "disk" && one.path === spot.path && one.of === of)?.id ??
      (await here.node.request("bench/open", { sessionId, kind: "disk", path: spot.path, ...(of && { of }) }))
    if (names) seek(paramOf(sessionId, tab), `${spot.on} ${spot.path}`, names)
    go(tab)
    dismiss(id)
  }
  return (
    <Button variant="outline" size="icon-sm" aria-label="Show" title="Show" onClick={() => void show().catch(tell)}>
      <FolderOpenIcon />
    </Button>
  )
}
