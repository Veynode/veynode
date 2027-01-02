import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sticker,
} from "@veynode/ui"
import { PlusIcon } from "lucide-react"
import { Fragment, type ReactNode, useState } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { useOnlyControlled } from "../../../shell/account"
import { folderName } from "../../agents/folder-name"
import { SessionIcon } from "../../agents/SessionIcon"
import { CardIcon } from "./CardIcon"
import { latestChats } from "./latest-chats"
import { appsOf, type Card, chatCard, toolsOf } from "./pinned"
import type { Cards } from "./use-cards"

const ICON = 22

/** After the cards: what else can be one, and the ways to more Apps and computers. */
export function PinMenu({ places, board }: { places: Place[]; board: Cards }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button type="button" data-part="pin" />}>
        <PlusIcon aria-hidden />
        Pin
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <Choices places={places} board={board} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Choices({ places, board }: { places: Place[]; board: Cards }) {
  const navigator = useAppNavigator()
  const isControlled = useOnlyControlled()
  const [chats] = useState(latestChats)
  const pinned = new Set(board.cards.map(({ key }) => key))
  const line = (card: Card, icon: ReactNode, title: string, detail: string | undefined) => (
    <DropdownMenuItem key={card.key} onClick={() => board.pin(card, true)}>
      <span className="grid size-5.5 flex-none place-items-center">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {detail && <span className="max-w-2/5 flex-none truncate text-xs text-muted-foreground">{detail}</span>}
    </DropdownMenuItem>
  )
  return (
    <>
      {chats.map((session) =>
        line(
          chatCard(session.id),
          <SessionIcon session={session} size={18} />,
          session.title,
          session.noFolder ? undefined : folderName(session.cwd),
        ),
      )}
      {chats.length > 0 && <DropdownMenuSeparator />}
      {places.map((place) => {
        const of = (detail?: string) =>
          [detail, places.length > 1 && place.name].filter(Boolean).join(" · ") || undefined
        const cards = [...toolsOf(place), ...appsOf(place)].filter(({ key }) => !pinned.has(key))
        if (cards.length === 0) return null
        return (
          <Fragment key={placeKey(place)}>
            {cards.map((card) => line(card, <CardIcon card={card} size={ICON} />, card.title, of(card.detail)))}
            <DropdownMenuSeparator />
          </Fragment>
        )
      })}
      <DropdownMenuItem onClick={() => navigator.openOverlay("store", { param: "apps" })}>
        <Sticker kind="store" size={ICON} />
        Get more Apps
      </DropdownMenuItem>
      {!isControlled && (
        <DropdownMenuItem onClick={() => navigator.openOverlay("computer")}>
          <Sticker kind="laptop" size={ICON} />
          Add a computer
        </DropdownMenuItem>
      )}
    </>
  )
}
