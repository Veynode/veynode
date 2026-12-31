import { homely, type Pull, type Session } from "@veynode/protocol"
import { Spinner, timeOf, Tooltip, TooltipContent } from "@veynode/ui"
import { FolderIcon, GitBranchIcon } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState } from "react"

import { AgentIcon } from "../../shell/AgentIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { later } from "../../shell/later"
import { badgeLabelOf, updateStateOf, useUpdateStep } from "../../shell/update-state"
import { isPlaceHeld, type Place, tooOld } from "../../data/nodes"
import { computerName, folderName } from "./folder-name"
import { markOf } from "./folders"
import { isOnTheWay } from "./on-the-way"
import { PullIcon, pullWords } from "./PullIcon"
import { hasSticker, SessionIcon } from "./SessionIcon"

/** How long the pointer rests on a session row before its floating preview card appears. */
const REST_MS = 600
/** While moving from one row to the next, skip the initial wait. */
const WARM_MS = 180
/** So long the pointer may be beside the card or over another row on its way there. */
const WAY_MS = 200

/** It brings what reads a log and plays a page, which the list does without. */
const CardRows = later(async () => (await import("./CardRows")).CardRows, null)

export type SessionPreview = {
  session: Session
  place: Place
  /** Shown uniformly across all sessions when more than one computer is connected. */
  showComputer: boolean
  started: number
  open: boolean
  pull: Pull | undefined
}

/** The row it was opened from, and where that was then: the card stays there, also when the row goes elsewhere. */
type Target = { row: HTMLElement; id: string; anchor: { getBoundingClientRect: () => DOMRect } }

function previewIdOf(row: HTMLElement | null): string | undefined {
  if (!row?.isConnected) return undefined
  if (row.closest("[data-lifted], [data-menu-open], [data-popup-open]")) return undefined
  if (row.querySelector("input")) return undefined
  return row.dataset.previewSession || undefined
}

/**
 * Floating preview card shown beside a hovered sidebar session row: full title, current status,
 * latest message or waiting prompt, what runs in the background, its tabs, agent/terminal identity, exact timestamp
 * and folder. The pointer can go into it, to look at a task or a tab, open it or end it.
 * One shared card serves all rows so long session lists stay light.
 */
export function SessionHoverCard({ lookup }: { lookup: (id: string) => SessionPreview | undefined }) {
  const [target, setTarget] = useState<Target>()
  const [isOpen, setOpen] = useState(false)

  const card = useRef<HTMLDivElement>(null)
  /** Takes the card away at once. */
  const dismiss = useRef(() => {})

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    /** Undefined: it is in the card. */
    let under: HTMLElement | null | undefined = null
    /** The row whose card is open. */
    let shown: HTMLElement | undefined
    /** Where the pointer was last on that row. */
    let from = { x: 0, y: 0 }
    /** What happens unless the pointer gets to the card. */
    let otherwise: (() => void) | undefined
    let warmUntil = 0

    const rowOf = ({ target: el }: Event) =>
      el instanceof Element ? el.closest<HTMLElement>("[data-preview-session]") : null
    /** Also in the preview beside it. */
    const isInCard = ({ target: el }: Event) => el instanceof Element && el.closest("[data-hover-card]") !== null

    const stopWaiting = () => {
      clearTimeout(timer)
      otherwise = undefined
    }

    const show = (row: HTMLElement, id: string) => {
      stopWaiting()
      shown = row
      const rect = row.getBoundingClientRect()
      setTarget({ row, id, anchor: { getBoundingClientRect: () => rect } })
      setOpen(true)
    }

    const hide = (cool = false) => {
      stopWaiting()
      if (shown && !cool) warmUntil = Date.now() + WARM_MS
      if (cool) warmUntil = 0
      shown = undefined
      setOpen(false)
    }
    dismiss.current = () => hide(true)

    const wait = (then: () => void) => {
      clearTimeout(timer)
      otherwise = then
      timer = setTimeout(then, WAY_MS)
    }

    const isComing = (event: PointerEvent) =>
      card.current !== null &&
      isOnTheWay(from, { x: event.clientX, y: event.clientY }, card.current.getBoundingClientRect())

    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return
      if (shown && isInCard(event)) {
        under = undefined
        stopWaiting()
        return
      }
      const now = rowOf(event)
      if (now === under) return
      under = now
      const id = previewIdOf(now)
      if (!now || !id) {
        if (shown) wait(() => hide())
        else hide()
        return
      }
      if (shown) {
        if (now === shown) {
          from = { x: event.clientX, y: event.clientY }
          stopWaiting()
        } else if (isComing(event)) wait(() => show(now, id))
        else show(now, id)
        return
      }
      if (Date.now() < warmUntil) {
        show(now, id)
        return
      }
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (under !== now) return
        const fresh = previewIdOf(now)
        if (fresh) show(now, fresh)
      }, REST_MS)
    }

    const follow = (event: PointerEvent) => {
      if (event.pointerType === "touch") return
      if (!shown || under === shown) from = { x: event.clientX, y: event.clientY }
      else if (otherwise) {
        if (isComing(event)) wait(otherwise)
        // It went down the list after all.
        else if (under) otherwise()
      }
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

    const press = (event: Event) => {
      if (!isInCard(event)) hide(true)
    }

    const scroll = (event: Event) => {
      const row = shown ?? under
      if (row && event.target instanceof Node && event.target.contains(row)) leave()
    }

    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide(true)
    }

    document.addEventListener("pointerover", move)
    document.addEventListener("pointermove", follow, { passive: true })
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
      document.removeEventListener("pointermove", follow)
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

  const isShown = isOpen && preview !== undefined

  return (
    // What closes it is heard above, also what Base UI would hear: a press in the preview is none beside the card.
    <Tooltip open={isShown}>
      <TooltipContent
        ref={card}
        data-card=""
        data-hover-card=""
        arrow={false}
        anchor={connected?.anchor}
        side="right"
        align="start"
        alignOffset={-8}
        sideOffset={10}
        // The focus stays where the person writes.
        onMouseDown={(event) => event.preventDefault()}
      >
        {connected && preview && (
          <PreviewBody target={connected} preview={preview} isOpen={isShown} onGo={() => dismiss.current()} />
        )}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Near the foot of the window the card is moved up by its height. What holds it keeps the greatest height it had since
 * it was opened, so that a card that gets shorter, as when a tab is closed in it, does not move down.
 */
function useStaysPut(target: Target) {
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const card = body.current?.closest<HTMLElement>("[data-hover-card]")
    const holder = card?.parentElement
    if (!card || !holder) return
    holder.style.minHeight = ""
    const observer = new ResizeObserver(() => {
      holder.style.minHeight = `${holder.offsetHeight}px`
    })
    observer.observe(card)
    return () => observer.disconnect()
  }, [target])
  return body
}

type BodyProps = { target: Target; preview: SessionPreview; isOpen: boolean; onGo: () => void }

function PreviewBody({ target, preview, isOpen, onGo }: BodyProps) {
  const { session, place, showComputer, started, open, pull } = preview
  const body = useStaysPut(target)
  const updateStep = useUpdateStep(place)
  const updateState = updateStep ? updateStateOf(updateStep) : undefined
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
  const hostName = place.name || computerName(place)
  const when = session.updatedAt > 0 ? timeOf(session.updatedAt) : undefined
  const status = !isHeld
    ? tooOld(place.view) === "computer"
      ? { kind: "outdated" as const, label: "Too old for this page" }
      : { kind: "offline" as const, label: "Offline" }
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
  // Its mark is on the row beside the card, unless the person gave the chat another.
  const about = [(!status || hasSticker(session)) && agentName, subText].filter(Boolean).join(" · ")

  return (
    // No lines and no headings: one left edge, and only the room between them tells its parts.
    <div ref={body} data-slot="session-hover-card" className="w-76 p-4 text-left text-xs text-muted-foreground">
      <div className="text-[15px] leading-5 font-semibold break-words text-popover-foreground">{session.title}</div>

      <div className="mt-1 flex items-center gap-1.5">
        {status && (
          <>
            {status.kind === "running" ? (
              <Spinner className="size-3 flex-none" />
            ) : status.kind === "failed" ? (
              <span className="size-1.5 flex-none rounded-full bg-(--failed)" />
            ) : status.kind === "outdated" ? (
              <span data-state-dot="waiting" />
            ) : status.kind === "offline" ? (
              <span data-state-dot="idle" />
            ) : (
              <span data-state-dot={status.kind} />
            )}
            <span
              className={`flex-none ${
                status.kind === "waiting" || status.kind === "outdated"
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
            {about && <span className="flex-none">·</span>}
          </>
        )}
        {!status && <SessionIcon session={session} size={14} flat={false} />}
        {/* Its own icon does not say which agent it is. */}
        {session.agent !== undefined && hasSticker(session) && <AgentIcon agent={session.agent} size={13} />}
        <span className="min-w-0 truncate">{about}</span>
        {when && <span className="ml-auto flex-none tabular-nums">{when}</span>}
      </div>

      {words && (
        <div
          data-part="snippet"
          className={`mt-3 text-popover-foreground ${
            isCommand ? "rounded-md bg-muted px-2.5 py-2" : "line-clamp-3 text-[13px] leading-5 break-words"
          }`}
        >
          {/* Cut by itself, or the padding below it would show the start of a fourth line. */}
          {isCommand ? (
            <div className="line-clamp-3 font-mono text-[11px] leading-relaxed wrap-anywhere">{words}</div>
          ) : (
            words
          )}
        </div>
      )}

      <CardRows key={session.id} {...{ session, place, isOpen, onGo }} />

      {/* The name of a branch may be long, and only that gives way. */}
      {(showComputer || hasFolder || session.branch) && (
        <div className="mt-3.5 flex items-center gap-3 text-[11px]">
          {showComputer && (
            <span
              data-part="computer"
              className={`flex flex-none items-center gap-1.5 ${updateStep ? "max-w-44" : "max-w-26"}`}
            >
              <ComputerIcon place={place} size={16} />
              <span className="min-w-0 truncate">{hostName}</span>
              {updateStep && updateState && (
                <span
                  className={`flex-none rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold ${
                    updateState === "failed"
                      ? "bg-(--failed-tint) text-(--failed)"
                      : updateState === "busy"
                        ? "bg-(--info-tint) text-(--info)"
                        : "bg-(--waiting-tint) text-(--waiting)"
                  }`}
                >
                  {badgeLabelOf(updateStep)}
                </span>
              )}
            </span>
          )}
          {hasFolder && (
            <span className="flex max-w-26 flex-none items-center gap-1">
              <FolderIcon className="size-3 flex-none" />
              <span className="truncate">{folderName(homely(session.cwd))}</span>
            </span>
          )}
          {session.branch && (
            <span data-part="branch" className="flex min-w-0 items-center gap-1">
              <GitBranchIcon className="size-3 flex-none" />
              <span className="truncate">{session.branch}</span>
            </span>
          )}
        </div>
      )}
      {pull && (
        <div data-part="pull" className="mt-1.5 flex items-center gap-1.5 text-[11px]">
          <PullIcon pull={pull} className="mx-0.5 size-3" />
          <span className="min-w-0 truncate">{pullWords(pull)}</span>
        </div>
      )}
    </div>
  )
}
