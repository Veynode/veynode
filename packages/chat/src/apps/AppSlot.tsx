import { Button, Spinner } from "@veynode/ui"
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"

import type { AppHost } from "./host"

export type AppSlotProps = {
  host: AppHost
  /** The App put words into the composer. */
  onMessage?: (() => void) | undefined
  /** The person is done with the App, which says so. */
  onClose?: (() => void) | undefined
  /** In the conversation: what brings the App beside it. */
  onExpand?: (() => void) | undefined
  /** Another page lies over the one this is on. The App hears of it, and may rest. */
  covered?: boolean | undefined
  /** It is over the conversation, and not in it. */
  floats?: boolean
}

/**
 * The place an App runs in. It starts here, and goes on out of sight when this goes, until its host is stopped. It has
 * all of the place, to the edge of the screen, and is told what it has to keep clear of there.
 */
export function AppSlot({ host, onMessage, onClose, onExpand, covered = false, floats = false }: AppSlotProps) {
  const box = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  const inline = onExpand !== undefined
  const latest = useRef({ onMessage, onClose, onExpand })
  useEffect(() => {
    latest.current = { onMessage, onClose, onExpand }
  })
  useLayoutEffect(() => {
    if (!box.current || !foot.current) return
    const slot = {
      box: box.current,
      foot: foot.current,
      onMessage: () => latest.current.onMessage?.(),
      onClose: () => latest.current.onClose?.(),
    }
    if (!inline) return host.attach(slot)
    let seen = false
    const watch = new IntersectionObserver((looks) => (seen = looks.at(-1)?.isIntersecting ?? false))
    watch.observe(slot.box)
    const detach = host.attach({
      ...slot,
      inline: { isSeen: () => seen, onExpand: () => latest.current.onExpand?.(), floats },
    })
    return () => {
      watch.disconnect()
      detach()
    }
  }, [host, inline, floats])
  // After the one above, for the App is in this place then.
  useLayoutEffect(() => {
    if (box.current) host.setShown(box.current, !covered)
  }, [host, inline, floats, covered])
  const { status, error } = useSyncExternalStore(host.subscribe, host.read, host.read)
  return (
    <div data-slot="app-slot" className="relative size-full">
      <div ref={box} className="size-full" />
      <div
        ref={foot}
        aria-hidden
        className={`invisible absolute bottom-0 ${inline ? "" : "h-[var(--stack-inset-bottom,0px)]"}`}
      />
      {status !== "ready" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 pb-[var(--stack-inset-bottom,0px)] text-center text-sm text-muted-foreground">
          {status === "failed" ? (
            <>
              <p>{error}</p>
              <Button variant="outline" size="sm" onClick={host.start}>
                Try again
              </Button>
            </>
          ) : (
            <Spinner />
          )}
        </div>
      )}
    </div>
  )
}
