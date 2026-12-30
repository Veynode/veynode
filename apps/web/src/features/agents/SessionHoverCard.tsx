import type { Session } from "@veynode/protocol"
import { Spinner, timeOf, Tooltip, TooltipContent } from "@veynode/ui"
import { FolderIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { AgentIcon } from "../../shell/AgentIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { isPlaceHeld, type Place } from "../../data/nodes"
import { computerName } from "./folder-name"
import { markOf } from "./folders"
import { hasSticker, SessionIcon } from "./SessionIcon"

/** How long the pointer rests on a session row before its floating preview card appears. */
const REST_MS = 600
/** While moving from one row to the next, skip the initial wait. */
const WARM_MS = 180

export type SessionPreview = {
  session: Session
  place: Place
  /** Shown uniformly across all sessions when more than one computer is connected. */
  showComputer: boolean
  started: number
  open: boolean
}

function previewIdOf(row: HTMLElement | null): string | undefined {
  if (!row?.isConnected) return undefined
  if (row.closest("[data-lifted], [data-menu-open], [data-popup-open]")) return undefined
  if (row.querySelector("input")) return undefined
  return row.dataset.previewSession || undefined
}

/**
 * Floating preview card shown beside a hovered sidebar session row: full title, current status,
 * latest message or waiting prompt, agent/terminal identity, exact timestamp and folder path.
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
  const { session, place, showComputer, started, open } = preview
  const isHeld = isPlaceHeld(place)
  const mark = isHeld ? markOf(session, open ? session.id : undefined) : undefined
  const waits = mark === "waiting"
  const isCommand = waits && session.asking?.command !== undefined
  const words = waits ? session.asking?.text : session.said
  const agentName =
    session.agent === undefined
      ? session.onlyTabs
        ? "Session"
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

  return (
    <div data-slot="session-hover-card" className="w-76 p-3.5 text-left">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex-none">
          <SessionIcon session={session} size={18} flat={false} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm leading-snug font-medium break-words text-popover-foreground">{session.title}</div>
          {status && (
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              {status.kind === "running" ? (
                <Spinner className="size-3 text-muted-foreground" />
              ) : status.kind === "failed" ? (
                <span className="size-1.5 rounded-full bg-(--failed)" />
              ) : status.kind === "offline" ? (
                <span data-state-dot="idle" />
              ) : (
                <span data-state-dot={status.kind} />
              )}
              <span
                className={
                  status.kind === "waiting"
                    ? "font-medium text-(--waiting)"
                    : status.kind === "failed"
                      ? "font-medium text-(--failed)"
                      : status.kind === "done"
                        ? "font-medium text-(--link)"
                        : "text-muted-foreground"
                }
              >
                {status.label}
              </span>
            </div>
          )}
        </div>
      </div>

      {words && (
        <div
          data-part="snippet"
          className={
            isCommand
              ? "mt-2.5 line-clamp-3 rounded-sm bg-muted px-2.5 py-1.5 font-mono text-xs leading-relaxed break-all text-popover-foreground"
              : `mt-2.5 line-clamp-3 text-xs leading-relaxed break-words ${waits ? "text-popover-foreground" : "text-muted-foreground"}`
          }
        >
          {words}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-1.5 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            {/* Its own icon does not say which agent it is. */}
            {session.agent !== undefined && hasSticker(session) && (
              <span className="grid w-4 flex-none place-items-center">
                <AgentIcon agent={session.agent} size={14} />
              </span>
            )}
            <span className="min-w-0 truncate">{metaLeft}</span>
          </span>
          {when && <span className="flex-none tabular-nums">{when}</span>}
        </div>
        {showComputer && (
          <div data-part="computer" className="flex items-center gap-1.5 text-popover-foreground">
            <span className="grid w-4 flex-none place-items-center">
              <ComputerIcon place={place} size={16} />
            </span>
            <span className="min-w-0 truncate font-medium">{hostName}</span>
            {place.isHere && place.name && <span className="flex-none text-muted-foreground">· This computer</span>}
          </div>
        )}
        {!session.noFolder && session.cwd && (
          <div className="flex items-center gap-1.5 text-muted-foreground/80">
            <span className="grid w-4 flex-none place-items-center">
              <FolderIcon className="size-3.5" />
            </span>
            <span className="min-w-0 truncate">{session.cwd}</span>
          </div>
        )}
      </div>
    </div>
  )
}
