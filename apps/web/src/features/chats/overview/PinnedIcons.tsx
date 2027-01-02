import { Link } from "@veynode/navigation/react"
import { motion, Spinner, transitions } from "@veynode/ui"
import { type RefObject, useRef } from "react"

import { ComputerIcon } from "../../../shell/ComputerIcon"
import { RowMenu } from "../../../shell/RowMenu"
import { useLift } from "../../../shell/use-lift"
import { CardIcon } from "./CardIcon"
import type { App, Tool } from "./pinned"
import { placeAt } from "./place-at"
import type { Cards } from "./use-cards"
import { useOpenCard } from "./use-open-card"
import "./pinned-icons.css"

const ICON = 46

type PinnedIconsProps = {
  board: Cards
  /** There are several computers: each icon says whose it is. */
  hasOthers: boolean
}

/** The Apps and tools a person pinned, as on a phone's home screen. A long press lifts one, or asks what to do with it. */
export function PinnedIcons({ board, hasOthers }: PinnedIconsProps) {
  const list = useRef<HTMLUListElement>(null)
  const cards = board.cards.filter((card) => card.kind !== "chat")
  const layout = cards.map(({ key }) => key).join("\n")
  return (
    <ul ref={list} data-slot="pinned-icons" aria-label="Pinned Apps and tools">
      {cards.map((card) => (
        <PinnedIcon
          key={card.key}
          card={card}
          cards={cards}
          list={list}
          layout={layout}
          board={board}
          hasOthers={hasOthers}
        />
      ))}
    </ul>
  )
}

type PinnedIconProps = PinnedIconsProps & {
  card: Tool | App
  cards: (Tool | App)[]
  list: RefObject<HTMLUListElement | null>
  layout: string
}

function PinnedIcon({ card, cards, list, layout, board, hasOthers }: PinnedIconProps) {
  const { key, title, place } = card
  const { isThere, isOpening, to, open } = useOpenCard(card)
  const lift = useLift({ axis: "both", within: list, onLift: board.lift, onDrop: board.drop })
  const over = (point: { x: number; y: number }) => {
    const other = list.current ? cards[placeAt(list.current, point)] : undefined
    if (other && other.key !== key) board.moveOver(key, other.key)
  }
  const look = (
    <>
      <span data-part="picture">
        {isOpening ? <Spinner /> : <CardIcon card={card} size={ICON} />}
        {hasOthers && (
          <span data-part="badge">
            <ComputerIcon place={place} size={20} />
          </span>
        )}
      </span>
      <span data-part="name">{title}</span>
    </>
  )
  const label = hasOthers ? `${title}, ${place.name}` : title
  return (
    <RowMenu
      overlay="pinned"
      param={key}
      onOpen={lift.onMenu}
      items={null}
      row={
        <motion.li
          data-away={!isThere || undefined}
          layout="position"
          layoutDependency={layout}
          transition={transitions.settle}
          dragSnapToOrigin
          onDrag={(_, { point }) => over(point)}
          {...lift.item}
          {...lift.handle}
        />
      }
    >
      {to ? (
        <Link to={to} draggable={false} aria-label={label}>
          {look}
        </Link>
      ) : (
        // Not disabled: a long press still asks what to do with it.
        <button type="button" aria-disabled={!isThere || undefined} aria-label={label} onClick={open}>
          {look}
        </button>
      )}
    </RowMenu>
  )
}
