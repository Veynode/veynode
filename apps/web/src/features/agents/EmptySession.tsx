import type { Session } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"

import { usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import { NotConnected } from "../../shell/NotConnected"
import { BlankBeside } from "../bench/BlankBeside"
import { useOpeningTab } from "../bench/use-tabs"

/** On a phone, a session that has no chat and no terminal of its own: what can be opened in it. Its tabs are over this page. */
export function EmptySession({ session }: { session: Session }) {
  const place = usePlace(session.id)
  const loaded = useOfSession(session.id, (view) => view.loaded)
  const { open, opening } = useOpeningTab(session.id)
  if (!loaded && place.view.status !== "online") return <NotConnected place={place} />
  if (!loaded)
    return (
      <div className="grid flex-middle place-items-center">
        <Spinner />
      </div>
    )
  return <BlankBeside session={session} opening={opening} onOpen={(_, what) => open(what)} onReopen={undefined} />
}
