import type { OverlayComponent } from "@veynode/navigation/react"
import type { Session } from "@veynode/protocol"
import { Action, Actions, DialogHeader, DialogTitle, ROW_STICKER, Sticker, SwitchAction } from "@veynode/ui"
import { ChevronRightIcon } from "lucide-react"
import { useState } from "react"

import { usePlaces } from "../../../data/node"
import { placeKey } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { useOnlyControlled } from "../../../shell/account"
import { useWhere } from "../../agents/folder-name"
import { SessionIcon } from "../../agents/SessionIcon"
import { CardIcon } from "./CardIcon"
import { latestChats } from "./latest-chats"
import { appsOf, chatCard, toolsOf } from "./pinned"
import { usePinned } from "./use-cards"

/** What is pinned, for a phone: the latest chats, and what each computer has. On a wide screen it is a menu (`PinMenu`). */
export const PinDialog: OverlayComponent = () => {
  const navigator = useAppNavigator()
  const isControlled = useOnlyControlled()
  const places = usePlaces()
  const where = useWhere()
  const { now, pin } = usePinned(places, undefined)
  const [chats] = useState<Session[]>(latestChats)
  const pinned = new Set(now.map(({ key }) => key))
  const groups = places
    .map((place) => ({ place, cards: [...toolsOf(place), ...appsOf(place)] }))
    .filter(({ cards }) => cards.length > 0)
  const end = <ChevronRightIcon className="size-4 flex-none text-muted-foreground" />
  return (
    <>
      <DialogHeader>
        <DialogTitle>Pin</DialogTitle>
      </DialogHeader>
      <div className="flex min-w-0 flex-col gap-4">
        {groups.map(({ place, cards }) => (
          <section key={placeKey(place)} aria-label={place.name} className="flex flex-col gap-1.5">
            {places.length > 1 && <h3 className="truncate px-3 text-sm text-muted-foreground">{place.name}</h3>}
            <Actions>
              {cards.map((card) => (
                <SwitchAction
                  key={card.key}
                  icon={<CardIcon card={card} size={ROW_STICKER} />}
                  name={card.title}
                  detail={card.detail}
                  checked={pinned.has(card.key)}
                  onChange={(is) => pin(card, is)}
                />
              ))}
            </Actions>
          </section>
        ))}
        {chats.length > 0 && (
          <section aria-label="Latest chats" className="flex flex-col gap-1.5">
            <h3 className="px-3 text-sm text-muted-foreground">Latest chats</h3>
            <Actions>
              {chats.map((session) => {
                const card = chatCard(session.id)
                return (
                  <SwitchAction
                    key={card.key}
                    icon={
                      <span className="grid">
                        <SessionIcon session={session} size={24} />
                      </span>
                    }
                    name={session.title}
                    detail={where(session)}
                    checked={pinned.has(card.key)}
                    onChange={(is) => pin(card, is)}
                  />
                )
              })}
            </Actions>
          </section>
        )}
        <Actions>
          <Action
            icon={<Sticker kind="store" size={ROW_STICKER} />}
            name="Get more Apps"
            end={end}
            onClick={() => navigator.openOverlay("store", { param: "apps" })}
          />
          {!isControlled && (
            <Action
              icon={<Sticker kind="laptop" size={ROW_STICKER} />}
              name="Add a computer"
              end={end}
              onClick={() => navigator.openOverlay("computer")}
            />
          )}
        </Actions>
      </div>
    </>
  )
}
