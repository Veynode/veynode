import { Button } from "@veynode/ui"

import type { Place } from "../../../data/nodes"
import { useAppNavigator } from "../../../navigation"
import { Empty } from "../../../shell/Page"
import { newsOf, useWayBack } from "../../../shell/reach"
import { FirstAgents } from "./FirstAgents"
import { useSettled } from "./use-settled"
import { useNewcomer } from "./use-newcomer"

type PhoneFirstProps = { places: Place[]; lost: Place | undefined; isOffline: boolean }

/** In a phone's list while there is no chat: the agents to begin one with, or why none can begin. */
export function PhoneFirst({ places, lost, isOffline }: PhoneFirstProps) {
  const navigator = useAppNavigator()
  const isSettled = useSettled(places)
  const newcomer = useNewcomer(places, isSettled)
  if (newcomer) return <FirstAgents place={newcomer} />
  if (isOffline)
    return (
      <Empty title={(lost && newsOf(lost, true)) ?? "Not connected"} sticker="laptop" state="gone" main>
        {lost && <WayBack place={lost} />}
      </Empty>
    )
  if (!isSettled) return null
  return (
    <Empty title="No chats yet" detail="Start one here, and go on with it on any computer" sticker="newChat" main>
      <Button onClick={() => navigator.to("/new")}>New chat</Button>
    </Empty>
  )
}

/** Nothing for a computer that is known to be off. */
function WayBack({ place }: { place: Place }) {
  const back = useWayBack(place)
  return (
    back && (
      <Button variant="outline" onClick={back.act}>
        {back.label}
      </Button>
    )
  )
}
