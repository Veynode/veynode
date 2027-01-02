import { Link } from "@veynode/navigation/react"
import { motion, Spinner, transitions } from "@veynode/ui"
import { XIcon } from "lucide-react"
import { type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef } from "react"

import { nodes, useAnySession } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { stateOf } from "../../../shell/reach"
import { useLift } from "../../../shell/use-lift"
import { markOf } from "../../agents/folders"
import { useSessionWhere } from "../../agents/folder-name"
import { useSessionLink } from "../../agents/session-link"
import { SessionIcon } from "../../agents/SessionIcon"
import { markWords } from "../../agents/StatusMark"
import { CardIcon } from "./CardIcon"
import { PinMenu } from "./PinMenu"
import { placeAt } from "./place-at"
import type { App, Card, Tool } from "./pinned"
import type { Cards } from "./use-cards"
import { useOpenCard } from "./use-open-card"
import "./board.css"

const ICON = 34

/** What the person pinned: chats, Apps and a computer's Files, Terminal and Browser, in the order they drag them into. */
export function Board({ places, board }: { places: Place[]; board: Cards }) {
  const list = useRef<HTMLUListElement>(null)
  // Not passive, and there before the touch: a card that is lifted must keep the page from scrolling.
  useEffect(() => {
    const el = list.current
    const touch = (e: TouchEvent) => el?.querySelector("[data-lifted]") && e.cancelable && e.preventDefault()
    el?.addEventListener("touchmove", touch, { passive: false })
    return () => el?.removeEventListener("touchmove", touch)
  }, [])
  // As the computers over them, so that the columns are the same. Four of these would be too narrow for a title.
  const columns = places.length === 2 || places.length > 3 ? 2 : 3
  const layout = board.cards.map(({ key }) => key).join("\n")
  return (
    <ul ref={list} data-slot="board" aria-label="Pinned" style={{ "--columns": columns } as CSSProperties}>
      {board.cards.map((card) => (
        <Held key={card.key} card={card} list={list} layout={layout} board={board} />
      ))}
      <li>
        <PinMenu places={places} board={board} />
      </li>
    </ul>
  )
}

type HeldProps = { card: Card; list: RefObject<HTMLUListElement | null>; layout: string; board: Cards }

/** One card, which can be dragged, or moved with the same keys as a chat in the list. */
function Held({ card, list, layout, board }: HeldProps) {
  const { key } = card
  const lift = useLift({ axis: "both", within: list, onLift: board.lift, onDrop: board.drop })
  const press = (e: KeyboardEvent) => {
    const by = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as const)[e.key]
    if (!by || !e.shiftKey || !(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    board.step(key, by)
  }
  const over = (point: { x: number; y: number }) => {
    const to = list.current ? placeAt(list.current, point) : -1
    // The last one is the button.
    const other = board.cards[to]
    if (other && other.key !== key) board.moveOver(key, other.key)
  }
  const unpin = () => board.pin(card, false)
  return (
    <motion.li
      layout="position"
      layoutDependency={layout}
      transition={transitions.settle}
      dragSnapToOrigin
      onDrag={(_, { point }) => over(point)}
      onKeyDown={press}
      {...lift.item}
      {...lift.handle}
    >
      {card.kind === "chat" ? <ChatCard id={card.id} onUnpin={unpin} /> : <TabCard card={card} onUnpin={unpin} />}
    </motion.li>
  )
}

function Look({ icon, title, line }: { icon: ReactNode; title: string; line: string }) {
  return (
    <>
      <span data-part="icon">{icon}</span>
      <span data-part="title">{title}</span>
      <span data-part="line">{line}</span>
    </>
  )
}

function Unpin({ title, onUnpin }: { title: string; onUnpin: () => void }) {
  return (
    <button type="button" data-close="" title="Unpin" aria-label={`Unpin ${title}`} onClick={onUnpin}>
      <XIcon aria-hidden />
    </button>
  )
}

/** It hears of its chat alone, so the others are not drawn when that does something. */
function ChatCard({ id, onUnpin }: { id: string; onUnpin: () => void }) {
  const session = useAnySession(id)
  return session && <KnownChat session={session} onUnpin={onUnpin} />
}

function KnownChat({
  session,
  onUnpin,
}: {
  session: NonNullable<ReturnType<typeof useAnySession>>
  onUnpin: () => void
}) {
  const { id, title, agent } = session
  const to = useSessionLink()(session)
  const where = useSessionWhere(session)
  const mark = markOf(session)
  return (
    <>
      <Link
        to={to}
        prepare={agent !== undefined}
        draggable={false}
        data-part="card"
        onPointerDown={() => void nodes.of(id).node.readAhead(id)}
      >
        <Look
          icon={<SessionIcon session={session} size={ICON} />}
          title={title}
          line={mark ? markWords[mark] : where}
        />
      </Link>
      <Unpin title={title} onUnpin={onUnpin} />
    </>
  )
}

function TabCard({ card, onUnpin }: { card: Tool | App; onUnpin: () => void }) {
  const { place, title, detail } = card
  const { isThere, isOpening, to, open } = useOpenCard(card)
  const look = (
    <Look
      icon={isOpening ? <Spinner /> : <CardIcon card={card} size={ICON} />}
      title={title}
      line={isThere ? [detail, place.name].filter(Boolean).join(" · ") : stateOf(place)}
    />
  )
  return (
    <>
      {to ? (
        <Link to={to} draggable={false} data-part="card">
          {look}
        </Link>
      ) : (
        <button type="button" data-part="card" disabled={!isThere} onClick={open}>
          {look}
        </button>
      )}
      <Unpin title={title} onUnpin={onUnpin} />
    </>
  )
}
