import { FAR_TABS_SINCE, type Session } from "@veynode/protocol"
import type { ComponentProps } from "react"

import { usePlace, usePlaces } from "../../data/node"
import { placeKey, showsDesktop } from "../../data/nodes"
import { BlankPage } from "./BlankPage"
import { offered } from "./kinds"
import { diskOf, farFrom, screenOf } from "./offers"
import { appsFrom, offeredApps, placesBeside } from "./offered-apps"
import { useAddChat } from "./use-add-chat"
import { useMoreChats } from "./use-more-chats"

type BlankBesideProps = { session: Session } & Pick<ComponentProps<typeof BlankPage>, "opening" | "onOpen" | "onReopen">

/** A blank tab beside a chat, or a session with nothing in it yet. Alone, as it is drawn again with all news of every computer. */
export function BlankBeside({ session, ...blank }: BlankBesideProps) {
  const { id: sessionId, agent, cwd } = session
  const place = usePlace(sessionId)
  const places = usePlaces()
  const { config, servers, webEngines } = place.view
  const hasAgent = agent !== undefined
  const hasWeb = webEngines !== undefined
  const own = {
    sessionId,
    offers: offered(config, {
      disk: diskOf(place, { own: place, path: cwd }),
      hasAgent,
      hasDesktop: showsDesktop(place),
      hasWeb,
    }),
    // Without a chat, as in Global, only those that need no conversation.
    apps: offeredApps(servers, !hasAgent),
    hasWeb,
  }
  const elsewhere = placesBeside(place, places).map((other) => {
    const { name, view } = other
    return {
      sessionId,
      of: placeKey(other),
      place: other,
      offers: [
        ...diskOf(other, { own: place, path: "" }),
        ...(place.view.protocol >= FAR_TABS_SINCE ? farFrom(other) : []),
        ...(showsDesktop(other) && view.global ? [screenOf(view.global.session.id, name)] : []),
      ],
      // Without an agent there is no conversation they could belong to.
      apps: hasAgent ? appsFrom(other, place) : [],
      hasWeb: false,
    }
  })
  // With things of others beside them it has to be said whose these are, too.
  const isAlone = elsewhere.every(({ offers, apps }) => offers.length + apps.length === 0)
  const first = useAddChat(session)
  const more = useMoreChats(session, blank.opening, blank.onOpen)
  return (
    <BlankPage
      {...blank}
      groups={[isAlone ? own : { ...own, place }]}
      session={session}
      chats={first ?? more}
      closed={more}
      elsewhere={elsewhere}
    />
  )
}
