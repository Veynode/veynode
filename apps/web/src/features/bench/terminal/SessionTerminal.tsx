import type { Session } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { NotConnected } from "../../../shell/NotConnected"
import { InstallBar } from "./InstallBar"
import { PageToSignIn } from "./PageToSignIn"
import { SignInBar } from "./SignInBar"
import { TerminalTab } from "./TerminalTab"

/** The shell of a session that is a terminal, in the place of a conversation. */
export function SessionTerminal({ session }: { session: Session }) {
  const terminal = useOfSession(session.id, (view) => view.state.terminal)
  const place = usePlace(session.id)
  if (!terminal && place.view.status !== "online") return <NotConnected place={place} />
  if (!terminal)
    return (
      <div className="grid flex-middle place-items-center">
        <Spinner />
      </div>
    )
  return (
    <>
      {session.installs && <InstallBar sessionId={session.id} installs={session.installs} ended={terminal.ended} />}
      {session.signsInTo && <SignInBar sessionId={session.id} agent={session.signsInTo} />}
      <PageToSignIn session={session} terminal={terminal.id} />
      <TerminalTab key={terminal.id} session={session} tab={terminal} main />
    </>
  )
}
