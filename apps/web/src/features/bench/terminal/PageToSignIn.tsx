import { useMutation } from "@tanstack/react-query"
import type { Session, TerminalSignIn } from "@veynode/protocol"
import { Button, Notice, useCopy } from "@veynode/ui"
import { XIcon } from "lucide-react"
import { useState } from "react"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { nodeMutation } from "../../../data/queries"
import { useAppNavigator } from "../../../navigation"
import { connected } from "../../../shell/connected"
import { tell } from "../../../shell/tell"
import { leadsToLocal } from "../links"
import { useBringTab } from "../use-tabs"

/** The terminal a page was opened for, by the tab of that page, and the address to come back to. */
const openedFor = new Map<string, { terminal: string; from: string }>()

/** What the terminals of a session wait for. Those of Tabs are told apart from the chats. */
function useSignIns(sessionId: string): TerminalSignIn[] | undefined {
  const { global } = usePlace(sessionId).view
  const own = useOfSession(sessionId, (view) => view.state.bench.signIns)
  return global?.session.id === sessionId ? global.bench.signIns : own
}

const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "")

/**
 * Over a terminal in which a command waits for the person to sign in on a page. At the computer itself the command has
 * opened that. From elsewhere it is opened on the device in their hand, unless it leads back to an address that only
 * the other computer has: then in a tab, which is a browser there.
 */
export function PageToSignIn({ session, terminal }: { session: Session; terminal: string }) {
  const { isHere } = usePlace(session.id)
  const page = useSignIns(session.id)?.find((one) => one.terminal === terminal)
  const [closed, setClosed] = useState<string>()
  if (isHere || !page || page.url === closed) return null
  return <Page key={page.url} session={session} page={page} onClose={() => setClosed(page.url)} />
}

function Page({ session, page, onClose }: { session: Session; page: TerminalSignIn; onClose: () => void }) {
  const { url, code, terminal } = page
  const { node, name } = usePlace(session.id)
  const navigator = useAppNavigator()
  const bring = useBringTab(session.id)
  const [copied, copy] = useCopy("Could not copy. Select the code instead")
  const inTab = useMutation({
    ...nodeMutation("bench/open", node),
    onMutate: () => ({ from: navigator.getState().url, go: bring() }),
    onSuccess: (tab, _params, { from, go }) => {
      openedFor.set(tab, { terminal, from })
      go(tab)
    },
  })
  return (
    <Notice className="mx-3 my-2">
      <span className="min-w-0 flex-1 wrap-anywhere">
        Sign in on {siteOf(url)}
        {code !== undefined && (
          <>
            {" with "}
            <code className="font-mono font-semibold select-all">{code}</code>
          </>
        )}
      </span>
      {code !== undefined && (
        <Button size="sm" variant="ghost" onClick={() => void copy(code)}>
          {copied ? "Copied" : "Copy"}
        </Button>
      )}
      {leadsToLocal(url) ? (
        <Button
          size="sm"
          title={`In a browser on ${name}`}
          busy={inTab.isPending}
          onClick={() => inTab.mutate({ sessionId: session.id, kind: "web", url })}
        >
          Open in a tab
        </Button>
      ) : (
        <Button size="sm" nativeButton={false} render={<a href={url} target="_blank" rel="noreferrer" />}>
          Open
        </Button>
      )}
      <Button size="icon-sm" variant="ghost" aria-label="Close" onClick={onClose}>
        <XIcon />
      </Button>
    </Notice>
  )
}

/** Over a page that was opened for a command: leads back once that does not wait for it any more. */
export function BackToTerminal({ session, tabId }: { session: Session; tabId: string }) {
  const { node } = usePlace(session.id)
  const navigator = useAppNavigator()
  const signIns = useSignIns(session.id)
  const opened = openedFor.get(tabId)
  if (!opened || signIns?.some(({ terminal }) => terminal === opened.terminal)) return null
  const goBack = () => {
    if (!connected(node)) return
    openedFor.delete(tabId)
    node.closeTabs(session.id, [tabId]).catch(tell)
    navigator.backTo(opened.from)
  }
  return (
    <Notice className="mx-3 my-2">
      {/* Whether it went well, only the terminal says. */}
      <span className="min-w-0 flex-1">The terminal no longer waits for this page</span>
      <Button size="sm" onClick={goBack}>
        Back to the terminal
      </Button>
    </Notice>
  )
}
