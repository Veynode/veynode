import type { BenchTab } from "@veynode/protocol"
import {
  Button,
  ContextMenu,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  motion,
  Reorder,
  transitions,
} from "@veynode/ui"
import { ChevronDownIcon, MousePointerClickIcon, XIcon } from "lucide-react"
import {
  type ComponentProps,
  createContext,
  Fragment,
  memo,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

import { useLift } from "../../shell/use-lift"
import { dropsAt } from "./disk/held"
import { TabIcon } from "./look"
import { ChatMark } from "./ChatMark"
import { NotSaved } from "./file/NotSaved"
import { keepFile } from "./use-tabs"
import { CLOSE, CLOSE_OTHERS, CLOSE_RIGHT, KEEP, othersOf, REOPEN, rightOf } from "./tab-menu"

export type StripTab = {
  id: string
  title: string
  sessionId: string
  tab: BenchTab
  count?: number | undefined
  working: boolean
  dropOn: string | undefined
}

function mark({ working, sessionId, tab }: StripTab, selected: boolean) {
  if (working)
    return (
      <span className="grid size-4 flex-none place-items-center" role="img" aria-label="The agent uses it">
        <MousePointerClickIcon className="size-3.5 text-primary" />
      </span>
    )
  if (tab.kind === "file") return <NotSaved sessionId={sessionId} path={tab.path} />
  return tab.kind === "chat" && <ChatMark sessionId={sessionId} tab={tab} isFront={selected} />
}

/** So much of the next tab is seen beside the one in front. */
const EDGE = 20
/** A dropped tab goes to its place in about 150ms, without swinging. */
const DROP = { bounceStiffness: 900, bounceDamping: 60 }

/**
 * Tabs, as a browser's: press, drag, middle click, the x, a menu, the arrow keys. It says what the
 * person did and draws what it is given.
 */
export function TabStrip({
  label,
  tabs,
  active,
  canReopen,
  onSelect,
  onClose,
  onMove,
  onReopen,
  places,
  onCarry,
  onLand,
  children,
}: {
  label: string
  tabs: StripTab[]
  active: string | undefined
  canReopen: boolean
  onSelect: (id: string) => void
  onClose: (ids: string[]) => void
  onMove: (id: string, to: number) => void
  onReopen: () => void
  /** Where else a tab can go, for its menu. */
  places?: ((id: string) => { label: string; onChoose: () => void }[]) | undefined
  /** A tab is held outside the strip, here in the window. Without a place it is not any more. */
  onCarry?: ((id: string, at: { x: number; y: number } | undefined) => void) | undefined
  /** It is let go there. True if it found a place. */
  onLand?: (() => boolean) | undefined
  /** Stands after the last tab, and after the menu of all of them: the + button. */
  children: ReactNode
}) {
  const line = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  /** The tab that is held outside the strip. */
  const [out, setOut] = useState<string>()
  /** The order while a tab is dragged. It is told once, when the tab is dropped. */
  const [order, setOrder] = useState<string[] | null>(null)
  /** After a click on an x the widths stay, so the next x comes under the pointer. */
  const [held, setHeld] = useState<Record<string, number> | null>(null)
  /** There are more tabs than it has room for: then a menu has all of them. */
  const [isFull, setIsFull] = useState(false)

  const elements = () => [...(strip.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])]

  /** The whole of the tab in front is to be seen. Only the strip scrolls: the page may be on its way in. */
  const show = () => {
    const tab = strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!strip.current || !list.current || !tab) return
    const el = strip.current
    const start = list.current.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft
    // With the first or the last one, also what stands before or after it.
    const left = tab.previousElementSibling ? start + tab.offsetLeft - EDGE : 0
    const right = tab.nextElementSibling ? start + tab.offsetLeft + tab.offsetWidth + EDGE : el.scrollWidth
    if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
    if (left < el.scrollLeft) el.scrollLeft = left
  }
  useEffect(() => {
    show()
    if (refocus.current)
      strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    refocus.current = false
  }, [active, tabs.length])
  // A tab gets another title, or the strip another width.
  const showAgain = useEffectEvent(() => {
    const el = strip.current
    if (!el) return
    // A pixel may be only rounding.
    setIsFull(el.scrollWidth > el.clientWidth + 1)
    if (!el.querySelector("[data-lifted]")) show()
  })
  useEffect(() => {
    const observer = new ResizeObserver(() => showAgain())
    if (strip.current) observer.observe(strip.current)
    if (list.current) observer.observe(list.current)
    return () => observer.disconnect()
  }, [])

  // Not passive: a lifted tab must keep the strip from scrolling, and a wheel turns it sideways.
  useEffect(() => {
    const el = strip.current
    const all = line.current
    if (!el || !all) return
    const touch = (e: TouchEvent) => el.querySelector("[data-lifted]") && e.cancelable && e.preventDefault()
    const wheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener("touchmove", touch, { passive: false })
    // Also over the buttons after the tabs.
    all.addEventListener("wheel", wheel, { passive: false })
    return () => {
      el.removeEventListener("touchmove", touch)
      all.removeEventListener("wheel", wheel)
    }
  }, [])

  // One that came meanwhile is at the end until the drop.
  const positions = order && new Map(order.map((id, i) => [id, i]))
  const drawn = positions
    ? tabs.toSorted((a, b) => (positions.get(a.id) ?? tabs.length) - (positions.get(b.id) ?? tabs.length))
    : tabs
  const drop = (id: string, keep: boolean) => {
    const to = drawn.findIndex((tab) => tab.id === id)
    const landed = out === id && keep && onLand?.() === true
    if (out !== undefined && !landed) onCarry?.(id, undefined)
    setOut(undefined)
    setOrder(null)
    // Let go outside, it is another's now, or is back where it was.
    if (out === id) return
    if (keep && to >= 0 && to !== tabs.findIndex((tab) => tab.id === id)) onMove(id, to)
  }

  /** Where it is now, also when the strip scrolls under a pointer that rests: Motion only looks while that moves. */
  const drag = (id: string, at: { x: number; y: number }) => {
    const { left: start = 0, right = 0, top = 0, bottom = 0 } = line.current?.getBoundingClientRect() ?? {}
    const isOut = onCarry !== undefined && (at.y < top || at.y > bottom || at.x < start || at.x > right)
    if (isOut || out !== undefined) onCarry?.(id, isOut ? at : undefined)
    setOut(isOut ? id : undefined)
    if (isOut) return
    const all = elements()
    const from = drawn.findIndex((tab) => tab.id === id)
    const own = all[from]?.getBoundingClientRect()
    if (!own || !list.current) return
    const { left } = list.current.getBoundingClientRect()
    // Where they are laid out, not where they are on their way there.
    const middle = (tab: HTMLElement) => left + tab.offsetLeft + tab.offsetWidth / 2
    // The strip is in layout order. Stop at the first neighbour the tab has not crossed.
    let to = from
    while (to > 0 && own.left < middle(all[to - 1]!)) to--
    if (to === from) while (to + 1 < all.length && own.right > middle(all[to + 1]!)) to++
    if (to === from) return
    const next = drawn.map((tab) => tab.id)
    next.splice(to, 0, ...next.splice(from, 1))
    setOrder(next)
  }

  const closeWithX = (id: string) => {
    const at = tabs.findIndex((tab) => tab.id === id)
    const widths = elements().map((tab) => tab.getBoundingClientRect().width)
    const next = tabs[at + 1]
    setHeld({
      ...Object.fromEntries(tabs.map((tab, i) => [tab.id, widths[i]!])),
      ...(next && { [next.id]: widths[at]! }),
    })
    onClose([id])
  }

  const key = (e: KeyboardEvent, id: string) => {
    const at = tabs.findIndex((tab) => tab.id === id)
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step && (e.ctrlKey || e.metaKey) && e.shiftKey) {
      onMove(id, Math.max(0, Math.min(tabs.length - 1, at + step)))
    } else if (step) {
      refocus.current = true
      onSelect(tabs[(at + step + tabs.length) % tabs.length]!.id)
    } else if (e.key === "Home" || e.key === "End") {
      refocus.current = true
      onSelect(tabs.at(e.key === "Home" ? 0 : -1)!.id)
    } else if (e.key === "Delete" || e.key === "Backspace") {
      refocus.current = true
      onClose([id])
    } else if (e.key === "Enter" || e.key === " ") {
      onSelect(id)
    } else return
    e.preventDefault()
  }

  // Unchanged tabs keep their handlers. Each action uses the last committed order and selection.
  const actions = useRef({ drag, drop, onSelect, onClose, closeWithX, key })
  useLayoutEffect(() => {
    actions.current = { drag, drop, onSelect, onClose, closeWithX, key }
  })

  // Tabs glide when the strip itself changes, not when the page around it does.
  const layout = JSON.stringify([drawn.map(({ id, title, count }) => [id, title, count]), held])

  return (
    <div ref={line} className="flex h-full min-w-0 flex-1 items-center gap-1" onPointerLeave={() => setHeld(null)}>
      <motion.div
        ref={strip}
        data-slot="tab-strip"
        layoutScroll
        // It cuts off what leaves it: so it is as high as its line and 3px wider than the tabs, for the shadow of one
        // that is lifted.
        className="-mx-[3px] flex h-full min-w-0 items-center overflow-x-auto overscroll-x-contain px-[3px] [scrollbar-width:none]"
      >
        <Reorder.Group
          ref={list}
          as="div"
          axis="x"
          role="tablist"
          aria-label={label}
          className="relative flex w-max flex-none items-center gap-1 p-px"
          values={drawn.map(({ id }) => id)}
          // Said in `drag`.
          onReorder={() => {}}
        >
          <MenuContext value={{ tabs, places, canReopen, onClose, onReopen }}>
            {drawn.map((tab) => (
              <Tab
                key={tab.id}
                {...tab}
                selected={tab.id === active}
                width={held?.[tab.id]}
                layout={layout}
                // The next x is under the pointer at once.
                still={held !== null && !order}
                list={list}
                out={out === tab.id}
                actions={actions}
              />
            ))}
          </MenuContext>
        </Reorder.Group>
      </motion.div>
      {isFull && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon" className="flex-none" aria-label="All tabs" title="All tabs" />}
          >
            <ChevronDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <AllTabs tabs={tabs} active={active} onSelect={onSelect} show={show} />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {children}
    </div>
  )
}

// Build actions and look up split destinations only while the menu is mounted.
type StripProps = ComponentProps<typeof TabStrip>

const MenuContext = createContext<Pick<StripProps, "tabs" | "places" | "onClose" | "canReopen" | "onReopen"> | null>(
  null,
)

function TabMenu({ id, onKeep }: { id: string; onKeep: (() => void) | undefined }) {
  const { tabs, places, canReopen, onClose, onReopen } = use(MenuContext)!
  return (
    <>
      {onKeep && (
        <>
          <DropdownMenuItem onClick={onKeep}>{KEEP}</DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuItem onClick={() => onClose([id])}>{CLOSE}</DropdownMenuItem>
      <DropdownMenuItem disabled={tabs.length === 1} onClick={() => onClose(othersOf(tabs, id))}>
        {CLOSE_OTHERS}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={tabs.at(-1)?.id === id} onClick={() => onClose(rightOf(tabs, id))}>
        {CLOSE_RIGHT}
      </DropdownMenuItem>
      {places?.(id).map((place, i) => (
        <Fragment key={place.label}>
          {i === 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onClick={place.onChoose}>{place.label}</DropdownMenuItem>
        </Fragment>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={!canReopen} onClick={onReopen}>
        {REOPEN}
      </DropdownMenuItem>
    </>
  )
}

function AllTabs({
  tabs,
  active,
  onSelect,
  show,
}: Pick<StripProps, "tabs" | "active" | "onSelect"> & { show: () => void }) {
  return (
    <DropdownMenuRadioGroup value={active}>
      {tabs.map((tab) => (
        <DropdownMenuRadioItem
          key={tab.id}
          value={tab.id}
          closeOnClick
          onClick={() => {
            onSelect(tab.id)
            // The one in front may have been scrolled away.
            if (tab.id === active) show()
          }}
        >
          <TabIcon sessionId={tab.sessionId} tab={tab.tab} size={20} />
          <span className="min-w-0 flex-1 truncate">{tab.title}</span>
          {tab.count ? <span className="text-xs text-muted-foreground tabular-nums">{tab.count}</span> : null}
          {mark(tab, tab.id === active)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

type TabProps = StripTab & {
  selected: boolean
  width: number | undefined
  /** Another one: the strip was laid out again. */
  layout: string
  still: boolean
  list: RefObject<HTMLDivElement | null>
  out: boolean
  actions: RefObject<{
    drag: (id: string, at: { x: number; y: number }) => void
    drop: (id: string, keep: boolean) => void
    onSelect: StripProps["onSelect"]
    onClose: StripProps["onClose"]
    closeWithX: (id: string) => void
    key: (e: KeyboardEvent, id: string) => void
  }>
}

/** One tab. Motion drags it and moves the others; when a press is a drag, useLift says. */
const Tab = memo(function Tab(tab: TabProps) {
  const { id, selected, width, layout, still, list, out, actions } = tab
  const { up, onMenu, item, handle } = useLift({
    axis: "x",
    within: list,
    onDrop: (keep) => actions.current.drop(id, keep),
  })
  const onSelect = () => actions.current.onSelect(id)
  const { tab: one, dropOn } = tab
  const onKeep = one.kind === "file" && one.preview ? () => keepFile(tab.sessionId, one) : undefined
  const target =
    one.kind === "disk" && dropOn !== undefined ? dropsAt({ on: dropOn, path: one.path }, "row") : undefined

  return (
    <ContextMenu onOpenChange={(opens, details) => opens && !onMenu() && details.cancel()}>
      <ContextMenuTrigger
        render={
          <Reorder.Item
            as="div"
            value={tab.id}
            layout="position"
            layoutDependency={layout}
            transition={still ? { duration: 0 } : transitions.settle}
            dragTransition={DROP}
            onDrag={(_, { point }) => actions.current.drag(id, point)}
            {...item}
          />
        }
        role="tab"
        data-slot="tab"
        data-tab={tab.id}
        {...target}
        aria-selected={selected}
        aria-label={tab.title}
        title={tab.title}
        tabIndex={selected ? 0 : -1}
        className={[
          "group/tab relative flex max-w-[178px] min-w-0 flex-none items-center pr-1.5 pl-2 text-sm",
          "outline-none select-none [-webkit-touch-callout:none]",
          selected || up ? "bg-muted" : "text-muted-foreground hover:bg-muted/60",
          up ? "shadow-sm" : "",
          out ? "opacity-0" : "",
        ].join(" ")}
        style={{ flex: width ? `0 0 ${width}px` : undefined }}
        {...handle}
        onPointerDown={(e) => {
          handle.onPointerDown(e)
          if (e.button === 0 && e.pointerType !== "touch" && !(e.target as Element).closest("[data-close]")) onSelect()
        }}
        // A finger selects when it lifts: until then it may be scrolling.
        onClick={(e) => !(e.target as Element).closest("[data-close]") && onSelect()}
        onDoubleClick={onKeep}
        // Or a middle press would start the browser's own scrolling.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onAuxClick={(e) => e.button === 1 && actions.current.onClose([id])}
        onKeyDown={(e) => actions.current.key(e, id)}
      >
        <TabIcon sessionId={tab.sessionId} tab={tab.tab} size={20} />
        {/* Tabs do not shrink, the strip scrolls. Only a long title, such as a web page's, fades out. */}
        <span
          className={`min-w-0 flex-1 overflow-hidden mask-r-from-[calc(100%-8px)] pr-2 pl-1.5 whitespace-nowrap ${onKeep ? "italic" : ""}`}
        >
          {tab.title}
        </span>
        {tab.count ? <span className="pr-1 text-xs text-muted-foreground tabular-nums">{tab.count}</span> : null}
        {mark(tab, selected)}
        {/* Delete does the same from the keyboard. A finger hits it in the whole end of the tab, as high as the strip. */}
        <span
          data-close=""
          aria-hidden
          className={`relative grid size-[18px] flex-none place-items-center rounded-full hover:bg-foreground/10 ${selected ? "" : "opacity-0 group-hover/tab:opacity-100 pointer-coarse:invisible"} pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3.5 pointer-coarse:after:-right-2 pointer-coarse:after:-left-4`}
          onClick={() => actions.current.closeWithX(id)}
        >
          <XIcon className="size-3" />
        </span>
      </ContextMenuTrigger>
      <DropdownMenuContent className="w-56">
        <TabMenu id={id} onKeep={onKeep} />
      </DropdownMenuContent>
    </ContextMenu>
  )
})
