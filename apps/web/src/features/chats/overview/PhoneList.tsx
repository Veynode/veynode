import { usePlaces } from "../../../data/node"
import { useAppNavigator } from "../../../navigation"
import { SessionList } from "../../agents/SessionList"
import { PinnedIcons } from "./PinnedIcons"
import { useCards } from "./use-cards"
import { useSettled } from "./use-settled"

/** The list of chats on a phone: with those that are pinned are the Apps and tools that the person pinned, if any. */
export function PhoneList() {
  const navigator = useAppNavigator()
  const places = usePlaces()
  const board = useCards(places, useSettled(places), false)
  const hasIcons = board.cards.some(({ kind }) => kind !== "chat")
  return (
    <SessionList
      pins={{
        icons: hasIcons ? <PinnedIcons board={board} hasOthers={places.length > 1} /> : undefined,
        onAdd: () => navigator.openOverlay("pin"),
      }}
    />
  )
}
