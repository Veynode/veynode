import { useQuery } from "@tanstack/react-query"
import type { Pull, Session } from "@veynode/protocol"
import { Spinner, timeOf, Tooltip, TooltipContent } from "@veynode/ui"
import { FolderIcon, GitBranchIcon } from "lucide-react"
import { Fragment, useEffect, useState } from "react"

import { AgentIcon } from "../../shell/AgentIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { homely } from "../../shell/homely"
import { isPlaceHeld, type Place } from "../../data/nodes"
import { TabIcon, titleOf } from "../bench/look"
import { tabsQuery } from "../bench/list-queries"
import { isShown } from "../bench/global-tabs"
import { computerName } from "./folder-name"
import { markOf } from "./folders"
import { PullIcon, pullWords } from "./PullIcon"
import { hasSticker, SessionIcon } from "./SessionIcon"

/** How long the pointer rests on a session row before its floating preview card appears. */
const REST_MS = 600
/** While moving from one row to the next, skip the initial wait. */
const WARM_MS = 180
/** Rows for tabs: of more than these the last one counts the rest. */
const MOST_TABS = 6

export type SessionPreview = {
  session: Session
  place: Place
  /** Shown uniformly across all sessions when more than one computer is connected. */
  showComputer: boolean
  started: number
  open: boolean
  pull: Pull | undefined
}

function previewIdOf(row: HTMLElement | null): string | undefined {
  if (!row?.isConnected) return undefined
  if (row.closest("[data-lifted], [data-menu-open], [data-popup-open]")) return undefined
  if (row.querySelector("input")) return undefined
  return row.dataset.previewSession || undefined
}

/**
 * Floating preview card shown beside a hovered sidebar session row: full title, current status,
 * latest message or waiting prompt, its tabs, agent/terminal identity, exact timestamp and folder path.
 * One shared card serves all rows so long session lists stay light.
 */
export function SessionHoverCard({ lookup }: { lookup: (id: string) => SessionPreview | undefined }) {
  const [target, setTarget] = useState<{ row: HTMLElement; id: string }>()
  const [isOpen, setOpen] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let under: HTMLElement | null = null
    let open = false
    let warmUntil = 0

    const rowOf = ({ target: el }: Event) =>
      el instanceof Element ? el.closest<HTMLElement>("[data-preview-session]") : null

    const show = (row: HTMLElement, id: string) => {
      open = true
      setTarget({ row, id })
      setOpen(true)
    }

    const hide = (cool = false) => {
      clearTimeout(timer)
      if (open && !cool) warmUntil = Date.now() + WARM_MS
      if (cool) warmUntil = 0
      open = false
      setOpen(false)
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return
      const now = rowOf(event)
      if (now === under) return
      under = now
      const id = previewIdOf(now)
      if (!now || !id) {
        hide(false)
        return
      }
      clearTimeout(timer)
      if (open || Date.now() < warmUntil) {
        show(now, id)
        return
      }
      timer = setTimeout(() => {
        if (under !== now) return
        const fresh = previewIdOf(now)
        if (fresh) show(now, fresh)
      }, REST_MS)
    }

    const focus = (event: FocusEvent) => {
      const now = rowOf(event)
      if (!now?.matches(":focus-visible")) return
      const id = previewIdOf(now)
      if (id) show(now, id)
    }

    const leave = () => {
      under = null
      hide(true)
    }

    const press = () => hide(true)

    const scroll = (event: Event) => {
      if (under && event.target instanceof Node && event.target.contains(under)) leave()
    }

    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide(true)
    }

    document.addEventListener("pointerover", move)
    document.addEventListener("pointerdown", press)
    document.addEventListener("focusin", focus)
    document.addEventListener("focusout", press)
    document.addEventListener("keydown", key)
    document.addEventListener("scroll", scroll, { capture: true, passive: true })
    document.documentElement.addEventListener("pointerleave", leave)
    window.addEventListener("blur", leave)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("pointerover", move)
      document.removeEventListener("pointerdown", press)
      document.removeEventListener("focusin", focus)
      document.removeEventListener("focusout", press)
      document.removeEventListener("keydown", key)
      document.removeEventListener("scroll", scroll, { capture: true })
      document.documentElement.removeEventListener("pointerleave", leave)
      window.removeEventListener("blur", leave)
    }
  }, [])

  const connected = target?.row.isConnected ? target : undefined
  const preview = connected ? lookup(connected.id) : undefined

  return (
    <Tooltip open={isOpen && preview !== undefined} disableHoverablePopup onOpenChange={(to) => !to && setOpen(false)}>
      <TooltipContent
        data-card=""
        arrow={false}
        anchor={connected?.row}
        side="right"
        align="start"
        alignOffset={-8}
        sideOffset={10}
        className="pointer-events-none"
      >
        {preview && <PreviewBody preview={preview} />}
      </TooltipContent>
    </Tooltip>
  )
}

function PreviewBody({ preview }: { preview: SessionPreview }) {
  const { session, place, showComputer, started, open, pull } = preview
  const isHeld = isPlaceHeld(place)
  const mark = isHeld ? markOf(session, open ? session.id : undefined) : undefined
  const waits = mark === "waiting"
  const isCommand = waits && session.asking?.command !== undefined
  const words = waits ? session.asking?.text : session.said
  const agentName =
    session.agent === undefined
      ? session.onlyTabs
        ? "Space"
        : "Terminal"
      : (place.view.agents.find(({ id }) => id === session.agent)?.name ?? session.agent)
  const subText = started > 0 ? `${started} sub-chat${started === 1 ? "" : "s"}` : ""
  const metaLeft = [agentName, subText].filter(Boolean).join(" · ")
  const hostName = place.name || computerName(place)
  const when = session.updatedAt > 0 ? timeOf(session.updatedAt) : undefined
  const status = !isHeld
    ? { kind: "offline" as const, label: "Offline" }
    : waits
      ? { kind: "waiting" as const, label: "Waiting for you" }
      : mark === "running"
        ? { kind: "running" as const, label: "Working" }
        : session.failed
          ? { kind: "failed" as const, label: "Failed" }
          : mark === "done"
            ? { kind: "done" as const, label: "Unread" }
            : undefined

  const hasFolder = !session.noFolder && !!session.cwd

  return (
    // One column of icons and one of words, so that everything written starts at the same edge.
    <div
      data-slot="session-hover-card"
      className="grid w-76 grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 p-3.5 text-left text-xs text-muted-foreground"
    >
      <span className="justify-self-center">
        <SessionIcon session={session} size={hasSticker(session) ? 20 : 18} flat={false} />
      </span>
      <div className="flex items-baseline gap-2">
        <div className="min-w-0 flex-1 text-sm leading-snug font-medium break-words text-popover-foreground">
          {session.title}
        </div>
        {when && <span className="flex-none tabular-nums">{when}</span>}
      </div>

      <div className="col-start-2 mt-1 flex items-center gap-1.5">
        {status && (
          <>
            {status.kind === "running" ? (
              <Spinner className="size-3 flex-none" />
            ) : status.kind === "failed" ? (
              <span className="size-1.5 flex-none rounded-full bg-(--failed)" />
            ) : status.kind === "offline" ? (
              <span data-state-dot="idle" />
            ) : (
              <span data-state-dot={status.kind} />
            )}
            <span
              className={`flex-none ${
                status.kind === "waiting"
                  ? "font-medium text-(--waiting)"
                  : status.kind === "failed"
                    ? "font-medium text-(--failed)"
                    : status.kind === "done"
                      ? "font-medium text-(--link)"
                      : ""
              }`}
            >
              {status.label}
            </span>
            <span className="flex-none">·</span>
          </>
        )}
        {/* Its own icon does not say which agent it is. */}
        {session.agent !== undefined && hasSticker(session) && <AgentIcon agent={session.agent} size={13} />}
        <span className="min-w-0 truncate">{metaLeft}</span>
      </div>

      {words && (
        <div
          data-part="snippet"
          className={`col-start-2 mt-2 line-clamp-3 leading-relaxed ${
            isCommand
              ? "rounded-sm bg-muted px-2.5 py-1.5 font-mono break-all text-popover-foreground"
              : `break-words ${waits ? "text-popover-foreground" : ""}`
          }`}
        >
          {words}
        </div>
      )}

      <Tabs session={session} place={place} />

      {(showComputer || hasFolder || session.branch) && (
        <div className="col-span-2 mt-3 grid grid-cols-subgrid items-center gap-y-1.5 border-t border-border/60 pt-2.5">
          {showComputer && (
            <>
              <span className="justify-self-center">
                <ComputerIcon place={place} size={20} />
              </span>
              <span data-part="computer" className="min-w-0 truncate font-medium text-popover-foreground">
                {hostName}
              </span>
            </>
          )}
          {hasFolder && (
            <>
              <FolderIcon className="size-4 justify-self-center" />
              <span className="min-w-0 truncate">{homely(session.cwd)}</span>
            </>
          )}
          {session.branch && (
            <>
              <GitBranchIcon className="size-4 justify-self-center" />
              <span data-part="branch" className="min-w-0 truncate">
                {session.branch}
              </span>
            </>
          )}
          {pull && (
            <>
              <PullIcon pull={pull} className="size-4 justify-self-center" />
              <span data-part="pull" className="min-w-0 truncate">
                {pullWords(pull)}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** What is beside the session, in the same two columns. */
function Tabs({ session, place }: { session: Session; place: Place }) {
  const { data } = useQuery(tabsQuery(place, session.id))
  // A blank one has nothing to say.
  const tabs = data?.filter((tab) => isShown(tab) && tab.kind !== "blank") ?? []
  if (tabs.length === 0) return null
  const shown = tabs.length > MOST_TABS ? tabs.slice(0, MOST_TABS - 1) : tabs
  const more = tabs.length - shown.length

  return (
    <div
      data-part="tabs"
      className="col-span-2 mt-3 grid grid-cols-subgrid items-center gap-y-1.5 border-t border-border/60 pt-2.5 text-popover-foreground"
    >
      {shown.map((tab) => (
        <Fragment key={tab.id}>
          <span className="grid justify-self-center">
            <TabIcon sessionId={session.id} tab={tab} size={20} />
          </span>
          <span className="min-w-0 truncate">{titleOf(session.id, tab)}</span>
        </Fragment>
      ))}
      {more > 0 && <span className="col-start-2 text-muted-foreground">{more} more</span>}
    </div>
  )
}
