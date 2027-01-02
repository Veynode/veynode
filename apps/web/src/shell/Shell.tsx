import { CatchBoundary } from "@tanstack/react-router"
import { useAtom } from "jotai"
import { type ComponentProps, type ReactNode, type RefObject, useEffect, useEffectEvent, useRef } from "react"
import {
  LonePage,
  renderPage,
  SplitView,
  StackView,
  useMode,
  useOfStack,
  useStackState,
} from "@veynode/navigation/react"
import {
  highlightInWorker,
  Sidebar,
  SidebarInset,
  SidebarProvider,
  SidebarResizer,
  sidebarSize,
  useCloseRequest,
} from "@veynode/ui"

import { isBench, type Slot } from "../navigation"
import { Logo } from "./Logo"
import { later } from "./later"
import { NotFound } from "./Lost"
import { PageError } from "./Page"
import { Sheet } from "./Sheet"
import { SidebarToggle } from "./SidebarToggle"
import { BENCH_BESIDE, useListOverPage, useListStays, useSidebarOpen, useTouched } from "./sidebar-open"
import { useFit } from "./use-fit"
import { orElse, savedAtom } from "./use-saved"
import { useFlyIn } from "./use-fly-in"
import { useSidebarSwipe } from "./use-sidebar-swipe"
import { useStrayFiles } from "./use-stray-files"

highlightInWorker()

/** The dialogs, whose frame no page needs at first. */
const Overlays = later(async () => (await import("./Overlays")).Overlays, null)

const sidebarWidthAtom = savedAtom("sidebar-width", orElse<number>(sidebarSize.default))

/**
 * The app's frame. On a wide screen the stack is laid out in regions: the list in the sidebar on the
 * paper, the main page on a sheet, with the bench beside it. On a phone it is one page at a time.
 */
export function Shell() {
  const wide = useMode() === "split"
  const [sidebarWidth, setSidebarWidth] = useAtom(sidebarWidthAtom)
  const [sidebarOpen, setSidebarOpen] = useSidebarOpen()
  const isOverPage = useListOverPage()
  const isBesideBench = useOfStack(({ stack }) => stack.some(isBench)) && !isOverPage
  useFit()
  useStrayFiles()
  useFlyIn(wide)
  return (
    <>
      {wide ? (
        <WideFrame open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SidebarResizer
            width={sidebarWidth}
            // It narrows first, so that the chat and the bench keep their room.
            reserve={isBesideBench ? BENCH_BESIDE : undefined}
            onWidthChange={setSidebarWidth}
          />
        </WideFrame>
      ) : (
        <PhoneFrame />
      )}
      <Overlays />
    </>
  )
}

/** Each page stands alone: one that throws is replaced where it is, and the rest of the app goes on. */
const renderSafely: typeof renderPage = (entry) => (
  <CatchBoundary getResetKey={() => entry.key} errorComponent={PageError}>
    {renderPage(entry)}
  </CatchBoundary>
)

function PhoneFrame() {
  return (
    // The lists are sidebar parts, so a phone keeps the provider around its pages.
    <SidebarProvider className="h-(--stack-window)">
      {useOfStack(({ notFound }) => notFound) ? (
        <LonePage>
          <NotFound />
        </LonePage>
      ) : (
        <StackView className="h-(--stack-window) w-full" renderPage={renderSafely} />
      )}
    </SidebarProvider>
  )
}

/** The bar of the window on Windows, on the glass above the list and the sheet. Shown only there (app.css). */
function WindowBar() {
  return (
    <div data-slot="window-bar" aria-hidden="true">
      <Logo size={16} />
      Veynode
    </div>
  )
}

/** Escape puts the sidebar away that lies over the page. What is open over it, such as a menu, hears of it alone. */
function useEscape(frame: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void) {
  const escape = useEffectEvent(onEscape)
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return
      const at = e.target as Element
      const isUnder = at.closest('[data-slot="sidebar-inset"]') !== null
      // In the page under it the key would stop the agent. In the list a title that is written has it first.
      if (isUnder ? e.eventPhase !== Event.CAPTURING_PHASE : e.eventPhase === Event.CAPTURING_PHASE) return
      if (at !== document.body && !frame.current?.contains(at)) return
      e.preventDefault()
      if (isUnder) e.stopPropagation()
      escape()
    }
    document.addEventListener("keydown", onKey, true)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey, true)
      document.removeEventListener("keydown", onKey)
    }
  }, [active, frame])
}

/** Not the bench: what is in its tabs begins by being mounted. */
const PREPARED = ["main"]

/** `children` goes on the sidebar's edge; the rest is the sidebar's state. */
function WideFrame({
  children,
  open,
  onOpenChange,
}: Required<Pick<ComponentProps<typeof SidebarProvider>, "children" | "open" | "onOpenChange">>) {
  const { notFound, overlays } = useStackState()
  const isTouched = useTouched()
  const isOver = useListOverPage()
  const stays = useListStays()
  const isAlone = isOver || !open
  const putAway = () => onOpenChange(false)
  const frame = useRef<HTMLDivElement>(null)
  // Not under a dialog, which is in the history: Back would close this one first.
  const isInFront = isOver && open && overlays.length === 0
  useCloseRequest(isInFront, putAway)
  useEscape(frame, isInFront, putAway)
  useSidebarSwipe(frame, { active: isTouched && !stays, isOver, open, onOpenChange })
  return (
    <SplitView
      style={{ height: "var(--stack-window)" }}
      renderPage={renderSafely}
      prepares={PREPARED}
      layout={({ list, main, bench }: { [slot in Slot]?: ReactNode }, entries) => (
        // `h-full`, not a screen height: the view gives the keyboard its room, and this follows.
        <SidebarProvider
          ref={frame}
          className="relative h-full min-h-0 bg-sidebar"
          data-over={isOver ? "" : undefined}
          data-stays={stays ? "" : undefined}
          open={open}
          onOpenChange={onOpenChange}
        >
          <WindowBar />
          {isOver && (
            // There before it is needed and after, so that it comes and goes with the list.
            <button
              type="button"
              data-slot="sidebar-scrim"
              data-open={open ? "" : undefined}
              inert={!open}
              aria-label="Hide the sidebar"
              onClick={putAway}
            />
          )}
          <Sidebar
            variant="inset"
            // What it was opened for is found.
            onClick={(e) =>
              isOver &&
              (e.target as Element).closest('a, [data-slot="sidebar-menu-button"], [data-leads]') !== null &&
              putAway()
            }
          >
            <div data-slot="sidebar-line" />
            {/* To close it, where the page has the one that opened it. */}
            {isOver && <SidebarToggle />}
            {list}
            {children}
          </Sidebar>
          <SidebarInset
            className="min-h-0 overflow-hidden"
            data-alone={isAlone ? "" : undefined}
            data-covered={isOver && open ? "" : undefined}
          >
            {notFound ? <NotFound /> : <Sheet page={entries.main} main={main} bench={bench} />}
            {/* It goes with the page. After it: the page says when it is in the way (see `bare`), and no line of the page
                moves the window from under it. */}
            <SidebarToggle inert={isOver && open} />
          </SidebarInset>
        </SidebarProvider>
      )}
    />
  )
}
