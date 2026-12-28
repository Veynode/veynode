import { CatchBoundary } from "@tanstack/react-router"
import { useAtom } from "jotai"
import type { ComponentProps, ReactNode } from "react"
import { LonePage, renderPage, SplitView, StackView, useMode, useStackState } from "@veynode/navigation/react"
import { highlightInWorker, Sidebar, SidebarInset, SidebarProvider, SidebarResizer, sidebarSize } from "@veynode/ui"

import type { Slot } from "../navigation"
import { Logo } from "./Logo"
import { later } from "./later"
import { NotFound } from "./Lost"
import { PageError } from "./Page"
import { Sheet } from "./Sheet"
import { sidebarOpenAtom } from "./sidebar-open"
import { useFit } from "./use-fit"
import { orElse, savedAtom } from "./use-saved"
import { useFlyIn } from "./use-fly-in"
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
  const [sidebarOpen, setSidebarOpen] = useAtom(sidebarOpenAtom)
  useFit()
  useStrayFiles()
  useFlyIn(wide)
  return (
    <>
      {wide ? (
        <WideFrame open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SidebarResizer width={sidebarWidth} onWidthChange={setSidebarWidth} />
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
      {useStackState().notFound ? (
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

/** Not the bench: what is in its tabs begins by being mounted. */
const PREPARED = ["main"]

/** `children` goes on the sidebar's edge; the rest is the sidebar's state. */
function WideFrame({ children, ...sidebar }: ComponentProps<typeof SidebarProvider>) {
  const { notFound } = useStackState()
  return (
    <SplitView
      style={{ height: "var(--stack-window)" }}
      renderPage={renderSafely}
      prepares={PREPARED}
      layout={({ list, main, bench }: { [slot in Slot]?: ReactNode }, entries) => (
        // `h-full`, not a screen height: the view gives the keyboard its room, and this follows.
        <SidebarProvider className="h-full min-h-0" {...sidebar}>
          <WindowBar />
          <Sidebar variant="inset" collapsible="icon">
            {list}
            {children}
          </Sidebar>
          <SidebarInset className="min-h-0 overflow-hidden">
            {notFound ? <NotFound /> : <Sheet page={entries.main?.key} main={main} bench={bench} />}
          </SidebarInset>
        </SidebarProvider>
      )}
    />
  )
}
