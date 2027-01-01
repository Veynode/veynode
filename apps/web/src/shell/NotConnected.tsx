import { Button, Spinner } from "@veynode/ui"

import { node, useNode, useOwnName, usePlaces } from "../data/node"
import { type Place, tooOld } from "../data/nodes"
import { HomeButton, Lost, LostButton } from "./Lost"
import { StartVeynode, useNeverStarted } from "./never-started"
import { Empty } from "./Page"
import { newsOf, useWayBack } from "./reach"
import { useWhyMissing } from "./use-session-of"

type NotConnectedProps = {
  /** Whose node it is. Without a word it is that of the computer the page comes from, or of one that is too old. */
  place?: Place | undefined
  /** It is what the person came for, not something beside it: there is room to say how Veynode is started. */
  main?: boolean
}

/** In place of what only a computer's node can tell. */
export function NotConnected({ place, main = false }: NotConnectedProps) {
  const places = usePlaces()
  const ownView = useNode()
  const own = ownView.status
  const ownName = useOwnName().name
  const neverStarted = useNeverStarted()
  // Without the node of the one the page comes from there is no way to another one's.
  const which = place ?? places.find(({ view }) => view.status === "outdated")
  const other = own === "online" && which?.id !== undefined ? which : undefined
  const at = other ?? { name: ownName, isHere: places[0]?.isHere ?? false, reach: ownView.reach, view: ownView, node }
  const back = useWayBack(at)
  const { name, reach, view } = at
  const { status } = view
  if (main && neverStarted) return <StartVeynode />
  if (status === "connecting")
    return (
      <div data-in-middle="" className="grid flex-1 place-items-center">
        <Spinner />
      </div>
    )
  if (reach === "lapse" || reach === "reconnecting")
    return (
      <div
        role="status"
        data-in-middle=""
        className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"
      >
        <Spinner />
        {newsOf(at)}
      </div>
    )
  if (places.length === 0) return <Empty title="No computer yet" detail="Add one on New first." sticker="laptop" />
  const old = tooOld(view)
  const [title, detail] =
    old === "computer"
      ? [`Veynode on ${name} is too old for this page`, "This page connects as soon as it is updated."]
      : old === "page"
        ? [
            `This page is too old for Veynode on ${name}`,
            "Reload it. If it stays as it is, update the computer or the gateway it comes from.",
          ]
        : status === "locked"
          ? ["This browser does not know Veynode's key yet", "Run vn in a terminal, and open the address it prints."]
          : [
              newsOf(at) ?? "Not connected",
              reach === "off"
                ? "This page connects as soon as it is there."
                : `${at.isHere ? "Veynode does not run on this computer" : `Veynode does not run on ${name}, or it cannot be reached`}. This page keeps trying.`,
            ]
  return main ? (
    <Lost mood="inactive" title={title} detail={detail}>
      {back && <LostButton onClick={back.act}>{back.label}</LostButton>}
    </Lost>
  ) : (
    <Empty
      title={title}
      detail={detail}
      sticker={status === "locked" ? "key" : "laptop"}
      state={old || status === "locked" ? undefined : "gone"}
    >
      {back && (
        <Button size="sm" variant="outline" onClick={back.act}>
          {back.label}
        </Button>
      )}
    </Empty>
  )
}

/** In place of a chat that is in no list. */
export function NoChat({ main = false }: { main?: boolean }) {
  const missing = useWhyMissing()
  if (useNode().status !== "online") return <NotConnected main={main} />
  if (missing !== undefined)
    return main ? (
      <Lost mood="observing" title={missing}>
        <HomeButton />
      </Lost>
    ) : (
      <Empty title={missing} sticker="newChat" state="gone" />
    )
  return (
    <div data-in-middle="" className="grid flex-1 place-items-center">
      <Spinner />
    </div>
  )
}
