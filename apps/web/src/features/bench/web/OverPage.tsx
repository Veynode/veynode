import type { WebPopup } from "@veynode/protocol"
import { Button, Spinner } from "@veynode/ui"
import { LockKeyholeIcon, XIcon } from "lucide-react"
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"

import type { NodeStore } from "../../../data/node"
import { tell } from "../../../shell/tell"
import { Asks, MayUse } from "./Asks"
import { Credentials } from "./Credentials"
import { Files } from "./Files"
import type { LivePage } from "./page"
import { Stage } from "./Stage"
import { StopDevices } from "./StopDevices"
import { useLivePage, usePageView } from "./use-page"

type Around = {
  node: NodeStore
  sessionId: string
  dark: boolean
  /** The keys go to what the page asks as it comes: not while the person writes somewhere else. */
  takesKeys: () => boolean
}

/** What stands over a page: what it asks, the fields of a sign-in, and the small windows it has opened. */
export function OverPage({ page, onDone, ...around }: Around & { page: LivePage; onDone: () => void }) {
  const { asks, signIn, wants, popups: all } = usePageView(page)
  const popups = all.filter(({ isTools }) => !isTools)
  return (
    <>
      <Files page={page} />
      {wants && (
        <MayUse
          key={wants.id}
          wants={wants}
          onAnswer={(isAllowed) => {
            page.allow(wants, isAllowed)
            onDone()
          }}
        />
      )}
      {signIn && (
        <Credentials
          asks={signIn}
          hasKeys
          onGive={(given) => void page.signIn(given).catch(tell)}
          onCancel={() => page.dropSignIn()}
          onLeave={() => page.dropSignIn(true)}
        />
      )}
      {asks?.kind === "login" && (
        <Credentials
          key={asks.id}
          asks={{ site: asks.site, name: "", password: true, code: false }}
          hasKeys={around.takesKeys()}
          onGive={(given) => {
            page.logIn(given)
            onDone()
          }}
          onCancel={() => page.logIn(undefined)}
        />
      )}
      {asks && asks.kind !== "login" && (
        <Asks
          asks={asks}
          takesKeys={around.takesKeys}
          onAnswer={(given) => {
            page.answer(given)
            onDone()
          }}
        />
      )}
      {popups.map((popup) => (
        <Popup key={popup.id} {...around} popup={popup} onEnd={() => page.dropPopup(popup.id)} />
      ))}
    </>
  )
}

/** The developer tools of the page's own browser: another page there, which is about this one. */
export function Tools({ popup, onEnd, ...around }: Around & { popup: WebPopup; onEnd: () => void }) {
  const { page, view, body } = usePopup(popup, around, onEnd)
  if (!page || !view) return null
  return (
    <div ref={body} role="region" aria-label="Developer tools" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PopupStage {...around} popup={popup} page={page} body={body} />
    </div>
  )
}

function usePopup(popup: WebPopup, { node, sessionId }: Around, onEnd: () => void) {
  const [tab] = useState({ id: popup.id, url: "" })
  const page = useLivePage(node, sessionId, tab, { isHere: false, isSeen: true, attempt: 0 })
  const view = usePageView(page)
  const body = useRef<HTMLDivElement>(null)
  const isOver = view?.status === "ended" || view?.status === "taken"
  const end = useEffectEvent(onEnd)
  useEffect(() => {
    if (isOver) end()
  }, [isOver])
  return { page, view, body }
}

function PopupStage({
  popup,
  page,
  body,
  ...around
}: Around & { popup: WebPopup; page: LivePage; body: RefObject<HTMLDivElement | null> }) {
  return (
    <Stage tabId={popup.id} page={page} isHere={false} isSeen isTools={popup.isTools === true} dark={around.dark}>
      {() => (
        <OverPage
          {...around}
          page={page}
          onDone={() => body.current?.querySelector<HTMLElement>("[data-page-keys]")?.focus()}
        />
      )}
    </Stage>
  )
}

/** A small window that a page has opened, as for a sign-in: over that page, with the address it is really at. */
function Popup({ popup, onEnd, ...around }: Around & { popup: WebPopup; onEnd: () => void }) {
  const { page, view, body } = usePopup(popup, around, onEnd)
  if (!page || !view) return null
  const { protocol = "", host = "" } = URL.canParse(view.url) ? new URL(view.url) : {}
  return (
    <div className="absolute inset-0 grid place-items-center bg-foreground/10 p-3 pb-[calc(12px+var(--page-foot,0px))]">
      <div
        role="dialog"
        data-slot="panel"
        aria-label={host ? `A window of ${host}` : "A window of the page"}
        className="flex size-full flex-col overflow-hidden bg-popover text-popover-foreground"
        style={{ maxWidth: popup.width, maxHeight: popup.height }}
      >
        <div className="flex h-10 flex-none items-center gap-2 border-b pr-1 pl-3 text-sm max-md:h-12">
          {view.isLoading ? (
            <Spinner className="size-4" />
          ) : (
            protocol === "https:" && <LockKeyholeIcon aria-hidden className="size-4 text-muted-foreground" />
          )}
          <span className="min-w-0 flex-1 truncate" title={view.url}>
            {host}
          </span>
          <StopDevices uses={view.uses} size="icon-sm" onStop={() => page.stopDevices()} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close this window"
            title="Close"
            onClick={() => {
              page.tell("Page.close")
              onEnd()
            }}
          >
            <XIcon />
          </Button>
        </div>
        <div ref={body} className="flex min-h-0 flex-1 flex-col [--stack-inset-bottom:0px]">
          <PopupStage {...around} popup={popup} page={page} body={body} />
        </div>
      </div>
    </div>
  )
}
