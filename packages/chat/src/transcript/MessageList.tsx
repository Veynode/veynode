import { getKeyboardState, typesOnScreen } from "@veynode/keyboard"
import { duration, SelectedText, Spinner, wayMs } from "@veynode/ui"
import {
  type Readings,
  type Samples,
  VirtualList,
  type VirtualListAround,
  type VirtualListHandle,
  type VirtualListPosition,
} from "@veynode/virtual-list"
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { type Kept, KeptContext } from "../parts/kept"
import { useChatRoom } from "../room/context"
import { FromWaiting } from "./FromWaiting"
import { giveScreenful, HeldRoom } from "./HeldRoom"
import { type Glide, holdBack, lift } from "./lift"
import { grow, leftOf, SENT_IN, useGlide } from "./use-glide"
import { type GoTo, useGoTo } from "./use-go-to"
import { completedSince, type Reply, type Seen, seenIn, newsSince } from "./news"
import { ScrollToEnd } from "./ScrollToEnd"
import { useAppInHand } from "./use-app-in-hand"
import { useLine } from "./use-line"

const QUESTION_FIELD = 'form:is([data-slot="question"], [data-slot="takeover"]) :is(input, textarea)'

/** What every row says of itself, whoever talks. */
export type ListRow = {
  id: string
  /** The space before it, in px. */
  above: number
  /** The sides on which its bubble meets another one of the same speaker: "above", "below" or both. */
  joins: string | undefined
  /** It is news to a reader who is further up: what is said or asked, not each step of the work. */
  news: boolean | number
  /** It is about to go. */
  goes?: boolean | undefined
}

/** As the list has it. `touched`: it keeps something, and is as high as it is. `asked`: what it asks the reader. */
type Item<T extends ListRow> = T & { touched: boolean; asked: string | undefined }

/**
 * A message that has just come. What was sent is shown wherever the reader is, and rises out of the composer. What
 * was received grows out of its speaker's corner, if the reader is there to see it. What waited, or was sent elsewhere,
 * and now begins a turn has `begun`: for a reader at the end it goes up, and its answer has the rest of the view, as with
 * one that is sent. Not if that takes away most of what was `said` right before it, by the row that this begins with.
 */
export type Arrival = { id: string; how: "sent" | "received" } | { id: string; how: "begun"; said?: string | undefined }

/** Where the reader is, further up, and what there was when they left the end. */
type ReadingPosition = VirtualListPosition & { seen: Seen | undefined }

/** The last message that was sent, which has the view to itself, and how high that was then. */
export type Topmost = { id: string; tall: number }

/** Where the reader is in a chat. It opens there again when it is given back. */
export type ReadingPlace = {
  /** Where it opens. Undefined: at its end. */
  defaultPosition?: ReadingPosition | undefined
  /** The reader has come to rest somewhere else, or leaves. Undefined: at the end. */
  onPositionChange?: ((position: ReadingPosition | undefined) => void) | undefined
  /** The message that had the view to itself when the chat was left: it has the same room again. */
  defaultTopmost?: Topmost | undefined
  onTopmostChange?: ((topmost: Topmost) => void) | undefined
  /** The reader leaves the end or is back there. This is said at once, also while they scroll. */
  onAtEndChange?: ((atEnd: boolean) => void) | undefined
  /** The end is less than a view away, or is not any more. Keep it the same function. */
  onNearEndChange?: ((near: boolean) => void) | undefined
}

/** The rows that are to stay for the reader, by their ids, as it is when it is called. */
export type Around = () => VirtualListAround | undefined

/** Where words that are selected in a chat can go, besides being copied. */
export type Quoting = {
  /** Along with what the person writes next. */
  onAdd: (text: string) => void
  /** To a side chat. Without it there is none. */
  onAside?: ((text: string) => void) | undefined
}

export type MessageListProps<T extends ListRow, S extends Samples> = ReadingPlace & {
  rows: T[]
  /** Draws one. Keep it the same function while it draws the same. */
  children: (row: T) => ReactNode
  samples: S
  /** How high a row is, with the space before it. Undefined for one that is drawn to know. */
  height: (row: T, width: number, by: Readings<S>) => number | undefined
  /** Keep it the same list while it says the same. Each one is shown once, whatever comes after it. */
  arrivals: readonly Arrival[]
  /** What came at the end does not glide in: it is the past. */
  still?: boolean | undefined
  /**
   * What was last goes, and something else comes in its place: the talk stays as high as it was until that has filled
   * the room. `by` is an id for each time it happens in a turn, and `turn` the row that began that.
   */
  holdsRoom?: { turn?: string | undefined; by?: string | undefined } | undefined
  /**
   * There is more before the first row. It is called early enough for a fling, and again when the reader `isClose` to
   * that.
   */
  onEarlier?: ((around: Around, isClose: boolean) => void) | undefined
  /** It is on its way then. */
  earlierComes?: boolean | undefined
  /** The last row is not the end. It is called when the reader comes close to it. */
  onLater?: ((around: Around) => void) | undefined
  /** And this before the button goes to the end. */
  onToEnd?: (() => Promise<void>) | undefined
  /**
   * The row that waits for the reader's answer. While its foot is out of sight, or it is none of these rows, the button
   * to the end says so.
   */
  asks?: { row: string | undefined; id: string; read?: (() => Promise<boolean>) | undefined } | undefined
  /** The last answer, while it is written and when it ends. */
  reply?: Reply | undefined
  /** Under the last row. */
  after?: ReactNode
  /** Under that: what is still to come. It stays where it is as the talk above it grows. */
  foot?: ReactNode
  quoting?: Quoting | undefined
  /** Brings a row into view, by its id, or a place in it. */
  goTo?: RefObject<GoTo | null> | undefined
}

/**
 * The scroll area of a chat, with Bots and with agents: only the rows near the view are in the page, the end stays in
 * view until the reader leaves it, and a button goes back there. Put it in a ChatRoom. What a row has to remember goes
 * through `useKept`.
 */
export function MessageList<T extends ListRow, S extends Samples>({
  rows,
  children,
  samples,
  height,
  arrivals,
  still = false,
  holdsRoom,
  onEarlier,
  earlierComes = true,
  onLater,
  onToEnd,
  asks,
  reply,
  after,
  foot,
  quoting,
  goTo,
  defaultPosition,
  onPositionChange,
  defaultTopmost,
  onTopmostChange,
  onAtEndChange,
  onNearEndChange,
}: MessageListProps<T, S>) {
  const room = useChatRoom()
  const area = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const start = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<VirtualListHandle>(null)
  const [atEnd, setAtEnd] = useState(defaultPosition === undefined)
  const [seen, setSeen] = useState(defaultPosition?.seen)
  // Nobody knows how many came as long as some of them are not here.
  const countNews = !atEnd && !onLater
  const news = useMemo(() => (countNews ? newsSince(rows, seen) : 0), [countNews, rows, seen])
  const [seesAsked, setSeesAsked] = useState<boolean>()
  const isMissed =
    asks !== undefined && (asks.row === undefined || !(seesAsked ?? (atEnd && asks.row === rows.at(-1)?.id)))
  // What comes can push the end away from a reader who is a little above it: it is news then.
  const last = useRef({ rows, reply })
  const asked = useRef(asks)
  useLayoutEffect(() => {
    last.current = { rows, reply }
    asked.current = asks
  }, [rows, reply, asks])
  const low = useRef<HTMLDivElement>(null)
  const lowHeight = useRef(0)
  const lastRow = useRef<string>(undefined)
  const glide = useGlide(content, low)
  const line = useLine({ list, start, end, stopGlide: glide.stop })
  useAppInHand({ area, list, glide })
  const { keptOf, touched } = useKeptRows()
  const question = asks?.row
  // Older rows keep getting measured. Only changes within this turn should use up its reserved space.
  const turn = holdsRoom?.turn
  const turnIndex = useMemo(
    () => (turn === undefined ? -1 : rows.findLastIndex((row) => row.id === turn)),
    [rows, turn],
  )
  const shift = useCallback((px: number) => {
    const box = content.current
    if (!box) return
    if (box.style.minHeight) box.style.minHeight = Number.parseFloat(box.style.minHeight) + px + "px"
    if (box.dataset.screenful) giveScreenful(box, Number(box.dataset.screenful) + px)
  }, [])
  const keepField = (target: EventTarget) => {
    if (target instanceof HTMLElement && target.matches(QUESTION_FIELD)) {
      const remaining = glide.stop()
      const view = area.current
      const form = target.closest("form")
      if (!view || !form) return
      // Leave the actions above the button that appears when a new reply arrives.
      const bottom = view.getBoundingClientRect().bottom - (end.current?.offsetHeight ?? 0) - 56
      const bounds = form.getBoundingClientRect()
      const edge =
        bounds.height < bottom - view.getBoundingClientRect().top
          ? bounds.bottom
          : target.getBoundingClientRect().bottom
      list.current?.hold(target, Math.max(-remaining, Math.min(0, edge - bottom)), { allowScroll: true })
    }
  }
  const request = asks?.id
  // A row that is as it was stays the same object, or each of them would be drawn again with every message.
  const [made] = useState(() => new WeakMap<T, Item<T>>())
  const items = useMemo(
    () =>
      rows.map((row) => {
        const isTouched = touched.has(row.id)
        const isAsked = row.id === question ? request : undefined
        const before = made.get(row)
        if (before?.touched === isTouched && before.asked === isAsked) return before
        const item = { ...row, touched: isTouched, asked: isAsked }
        made.set(row, item)
        return item
      }),
    [rows, touched, question, request, made],
  )
  // By hand, as the React Compiler leaves this component as it is: another function draws every row again.
  const drawRow = useCallback(
    (row: Item<T>) => (
      <KeptContext value={keptOf(row.id)}>
        <div data-row={row.id} data-joins={row.joins} data-goes={row.goes} style={{ paddingTop: row.above }}>
          {children(row)}
          {row.asked && <Foot key={row.asked} area={area} covered={end} onSight={setSeesAsked} />}
        </div>
      </KeptContext>
    ),
    [children, keptOf],
  )
  const first = rows[0]?.id
  /** The first row there was when the ones before it were asked for. */
  const [earlierThan, setEarlierThan] = useState<string>()

  // What comes pushes the talk up. The place it opens at is just there.
  const onFollow = (px: number) => {
    if (still || line.isFolding() || content.current?.querySelector("[data-opens]")) return
    // Has it grown itself, it goes up as well.
    const waits = lowHeight.current > 0
    const rests = waits && low.current?.offsetHeight === lowHeight.current
    // What waits becomes a row at any time, and would be drawn as low as the talk is then.
    const grows = !waits && lastRow.current === rows.at(-1)?.id
    glide.by(px, area.current?.clientHeight ?? 0, { rests, grows })
  }
  // The list has said by then what it followed.
  useLayoutEffect(() => {
    lowHeight.current = low.current?.offsetHeight ?? 0
    lastRow.current = rows.at(-1)?.id
  })

  /** Its answer has the rest of the view. */
  const topmost = useRef(defaultTopmost)
  const toEnd = () => {
    going.stop()
    // The browser's own smooth scroll takes as long as it likes. From far away only the last view of it is seen.
    const height = area.current?.clientHeight ?? 0
    const go = () => {
      const view = area.current
      if (!view) return
      const give = () => roomFor(topmost.current, view, content.current, start.current, end.current) !== undefined
      const isHere = give()
      list.current?.scrollToEnd({ onJump: (px) => glide.by(Math.min(px, height), height) })
      // What began a turn while they were far away has its room once its row is drawn.
      if (!isHere)
        requestAnimationFrame(() => {
          if (give()) list.current?.scrollToEnd()
        })
    }
    if (onToEnd) void onToEnd().then(() => requestAnimationFrame(go))
    else go()
  }

  const going = useGoTo({ area, list })
  const toQuestion = () => {
    glide.stop()
    // The row may be much higher than the view. What matters is where its answers are.
    const go = () => {
      const now = asked.current
      if (now?.row !== undefined && now.id === asks?.id) going.go(now.row, answerIn, "center")
    }
    // Reading the end can put a nested question under its parent's id.
    if (asks?.read) void asks.read().then((read) => read && requestAnimationFrame(go))
    else go()
  }
  useImperativeHandle(goTo, () => (id, place) => {
    if (!place) {
      going.stop()
      list.current?.scrollTo(id, { align: "center", smooth: true })
      return () => {}
    }
    going.go(id, place)
    return going.leaveOff
  })

  const [shown] = useState(() => new Set<string>())
  const endHold = useRef<() => void>(undefined)
  useEffect(() => () => endHold.current?.(), [])
  const makeRoom = useEffectEvent(() => {
    const view = area.current
    return view ? roomFor(topmost.current, view, content.current, start.current, end.current) : undefined
  })
  useLayoutEffect(() => {
    const view = area.current
    if (!view || !topmost.current) return
    // The list has drawn its rows by then, and nothing is painted yet.
    const opens = new ResizeObserver(() => {
      // A page that is built ahead has no size until it is seen.
      if (!view.clientHeight) return
      opens.disconnect()
      const wasAtEnd = view.scrollHeight - view.clientHeight - view.scrollTop <= 1
      if (makeRoom() !== undefined && wasAtEnd) list.current?.scrollToEnd()
    })
    opens.observe(view)
    return () => opens.disconnect()
  }, [])
  const tellTopmost = useEffectEvent((now: Topmost) => onTopmostChange?.(now))
  useEffect(() => {
    if (!area.current) return
    // The keyboard goes, or the window gets another size. It is after that of HeldRoom, which gives the room back.
    const sizes = new ResizeObserver(() => void makeRoom())
    sizes.observe(area.current)
    return () => sizes.disconnect()
  }, [])
  useLayoutEffect(() => {
    const view = area.current
    // What waits has come once already when it begins.
    const fresh = arrivals.filter(({ id, how }) => !shown.has(how === "begun" ? `${id} begun` : id))
    if (!view || fresh.length === 0) return
    for (const { id, how } of fresh) shown.add(how === "begun" ? `${id} begun` : id)
    const begun = fresh.find((one) => one.how === "begun")
    if (begun) {
      const row = rowIn(view, begun.id)
      const reads = atEnd && row && seenOver(row, view, start.current, begun.said) > 2 * BEFORE
      if (reads) {
        // The list has followed it already: back to where it was. What they read is held, and not the message: the foot
        // of the answer comes between the two.
        const px = glide.stop()
        list.current?.hold(rowBefore(view, row) ?? row, -px)
      }
      topmost.current = { id: begun.id, tall: withoutKeys(view) }
      tellTopmost(topmost.current)
      makeRoom()
      if (atEnd && !reads) {
        going.stop()
        // FromWaiting has it begin where it was seen.
        list.current?.scrollToEnd({ onJump: (px) => glide.by(px, view.clientHeight) })
      }
    }
    const isSent = fresh.some(({ how }) => how === "sent")
    // For these only, and not for one that comes next, as a command.
    const left = isSent ? room?.leaving.current : undefined
    if (room && isSent) room.leaving.current = undefined
    let up: Glide | undefined
    let isAlone = false
    if (isSent) {
      going.stop()
      // One that waits is no row yet, and stays where it is when it becomes one: the agent is at something else.
      const alone = fresh.find(({ id, how }) => how === "sent" && last.current.rows.some((row) => row.id === id))?.id
      if (alone) {
        topmost.current = { id: alone, tall: withoutKeys(view) }
        tellTopmost(topmost.current)
      }
      isAlone = alone !== undefined
      const top = alone === undefined ? undefined : makeRoom()
      list.current?.scrollToEnd({
        onJump: (px) => {
          // The talk takes as long as what rises out of the composer, or that would not go in an arc.
          const from = room?.editor.current?.getBoundingClientRect().top
          const lasts =
            top === undefined || from === undefined
              ? undefined
              : wayMs(from - view.getBoundingClientRect().top - top, duration.glide)
          glide.by(px, view.clientHeight, { lasts, inFrames: SENT_IN })
          if (lasts !== undefined) up = { px: glide.left(), ms: lasts }
        },
      })
      // From far away its row is not drawn yet.
      if (alone !== undefined && top === undefined)
        requestAnimationFrame(() => {
          if (makeRoom() !== undefined) list.current?.scrollToEnd()
        })
      // What was sent left the composer, which is lower by the next frame. The browser goes back by as much as that gave
      // way, and it is a part of the glide too: the room would hear of it only after this.
      requestAnimationFrame(() => {
        const before = view.scrollTop
        room?.land()
        const px = view.scrollTop - before
        // Not from far away: there it was just at the end.
        // Else it begins with the next frame, as what rises out of the composer does.
        if (px !== 0 && glide.isOn()) glide.by(px, view.clientHeight, { inFrames: SENT_IN - 1, lasts: up?.ms })
      })
    }
    /** Returns those that are not drawn. */
    const show = (all: Arrival[], inFrame: boolean) => {
      const some = all.filter(({ how }) => how !== "begun")
      if (some.length === 0) return some
      const drawn = new Map([...view.querySelectorAll<HTMLElement>("[data-row]")].map((row) => [row.dataset.row, row]))
      return some.filter(({ id, how }) => {
        const row = drawn.get(id)
        if (row && how === "received") grow(row, inFrame ? 0 : 1)
        else if (row && room?.editor.current) {
          const ms = lift(row, room.editor.current, left, inFrame ? SENT_IN - 1 : SENT_IN, up)
          endHold.current?.()
          // Not one that waits: what the agent is writing above it goes on.
          endHold.current =
            ms !== undefined && id === topmost.current?.id && content.current
              ? holdBack(row, content.current, ms)
              : undefined
        }
        return !row
      })
    }
    // From far away its row is drawn when the scroll is known, which is before the next frame is painted.
    const later = show(fresh, false)
    if (later.length > 0) requestAnimationFrame(() => show(later, true))
    // The answer has the whole view, and not what a keyboard on the screen leaves of it. While the agent works the
    // person may have more to say. Last, as what is above measures where the composer is.
    if (isAlone && typesOnScreen()) room?.editor.current?.blur()
  }, [arrivals, atEnd, room, glide, going, shown])

  return (
    <div data-slot="transcript" className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <div
        ref={area}
        data-slot="transcript-viewport"
        data-keyboard-scroll="end"
        role="region"
        aria-label="Messages"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the arrow keys scroll it
        tabIndex={0}
        // Not by a class: the list looks for it, also before the styles are there.
        style={{ overflowY: "auto" }}
        className="size-full min-h-0 min-w-0 scrollbar-thin scrollbar-gutter-stable overscroll-contain contain-content"
        {...line.handlers}
        onFocus={(event) => keepField(event.target)}
        onPointerDown={(event) => {
          // The list lets go on a press, even when the person only moves the caret.
          if (event.target === document.activeElement) keepField(event.target)
        }}
        onBlur={(event) => {
          if (event.target.matches(QUESTION_FIELD)) list.current?.hold(null)
        }}
        onKeyDown={(event) => {
          keepField(event.target)
          // The browser would go to the last row that is here. With Shift it only selects up to there.
          const isEnd = event.key === "End" || (event.metaKey && event.key === "ArrowDown")
          if (
            !onToEnd ||
            !isEnd ||
            event.shiftKey ||
            (event.target as Element).matches("input, textarea, [contenteditable]")
          )
            return
          event.preventDefault()
          toEnd()
        }}
      >
        {/* It cuts what hangs out below while the content glides, or there would be more to scroll. Sideways as well,
            where nothing hangs out: with a clip of one axis iOS draws it 1px further left while it moves. */}
        <div className="min-h-full overflow-clip">
          {/* As wide as the composer: 48rem between the room's 16px. */}
          <div ref={content} data-slot="transcript-content" className="relative mx-auto w-full max-w-[50rem] px-4">
            <div
              ref={start}
              className="flex h-[calc(var(--title-inset,0px)+24px)] items-end justify-center pb-1 text-muted-foreground"
            >
              {onEarlier && earlierComes && earlierThan === first && <Spinner className="size-4" />}
            </div>
            <HeldRoom
              content={content}
              start={start}
              end={end}
              turn={holdsRoom?.turn}
              by={holdsRoom?.by}
              has={(id) => rows.some((row) => row.id === id)}
              still={still}
            />
            <VirtualList
              ref={list}
              items={items}
              anchor="end"
              trackOffset={turnIndex === -1 ? undefined : { index: turnIndex, shift }}
              samples={samples}
              height={(row, width, by) => (row.touched ? undefined : height(row, width, by))}
              onNearStart={(around, isClose) => {
                if (!onEarlier) return
                if (isClose) setEarlierThan(first)
                onEarlier(around, isClose)
              }}
              hasLater={onLater !== undefined}
              onNearEnd={onLater}
              onAtEndChange={(now) => {
                setAtEnd(now)
                onAtEndChange?.(now)
                // The reader goes up on their own now: a long glide would move what they read.
                if (!now && glide.isOn()) glide.by(0, area.current?.clientHeight ?? 0, { rests: true })
                // Not when it opens further up.
                if (!now && atEnd) setSeen(seenIn(last.current.rows, last.current.reply))
              }}
              onFollow={onFollow}
              defaultPosition={defaultPosition}
              onPositionChange={(position) => onPositionChange?.(position && { ...position, seen })}
            >
              {drawRow}
            </VirtualList>
            {after}
            <div ref={low}>{foot}</div>
            <FromWaiting area={area} foot={foot} rows={rows} still={still} atEnd={atEnd} />
            {onNearEndChange && <Foot area={area} onSight={onNearEndChange} />}
            <div ref={end} className="h-[calc(var(--composer-inset,0px)+var(--talk-below,0px)+12px)]" />
          </div>
        </div>
      </div>
      <ScrollToEnd
        shown={!atEnd || onLater !== undefined || isMissed}
        news={news}
        completed={!atEnd && !onLater && completedSince(seen, reply)}
        asks={isMissed}
        onClick={({ currentTarget }) => {
          // It goes, and the arrow keys go on from here.
          if (document.activeElement === currentTarget) area.current?.focus({ preventScroll: true })
          if (isMissed) toQuestion()
          else toEnd()
        }}
      />
      <SelectedText
        box={area}
        read={isSaid}
        onAdd={
          quoting &&
          ((_, text) => {
            // First, as it may bring the composer back.
            quoting.onAdd(text)
            // What is said about it comes next. In the press itself, or a phone does not bring its keyboard.
            room?.editor.current?.focus()
          })
        }
        onAside={quoting?.onAside && ((_, text) => quoting.onAside?.(text))}
        inset={{ top: "var(--title-inset, 0px)", bottom: "calc(var(--composer-inset, 0px) + var(--talk-below, 0px))" }}
        seat={() => {
          const frame = room?.editor.current?.closest('[data-slot="composer-frame"]')
          return frame?.checkVisibility() ? frame : undefined
        }}
      />
    </div>
  )
}

/** Every word in a chat counts, whoever said it. */
const isSaid = () => true

/** A pending command can be in the middle of a subagent's work, well above the foot of the row. */
const answerIn = (row: Element) => row.querySelector("[data-answers], [data-ask-foot]")

type FootProps = {
  area: RefObject<HTMLElement | null>
  /** As high as what lies over the end of the talk. Without it what is less than a view further down is seen, too. */
  covered?: RefObject<HTMLElement | null>
  onSight: (sees: boolean) => void
}

/** The end of a row or of the talk, which tells whether the reader sees it. It takes no room. */
function Foot({ area, covered, onSight }: FootProps) {
  const foot = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const marker = foot.current
    const view = area.current
    if (!marker || !view) return
    const row = covered && marker.closest("[data-row]")
    const target = (row && answerIn(row)) || marker
    const tell = (looks: IntersectionObserverEntry[]) => {
      // A page under another one has no size, and nothing in it is in sight.
      const entry = looks.at(-1)
      if (view.clientHeight && entry)
        onSight(entry.isIntersecting && (target === marker || entry.intersectionRatio >= 0.5))
    }
    const top = covered ? Number.parseFloat(getComputedStyle(view).scrollPaddingTop) || 0 : 0
    const watch = new IntersectionObserver(tell, {
      root: view,
      rootMargin: `${-top}px 0px ${covered ? `${-(covered.current?.offsetHeight ?? 0)}px` : "100%"} 0px`,
      threshold: target === marker ? 0 : 0.5,
    })
    watch.observe(target)
    return () => {
      watch.disconnect()
      onSight(false)
    }
  }, [area, covered, onSight])
  return <span ref={foot} data-ask-foot={covered ? "" : undefined} className="absolute" />
}

/** What the rows keep while they are out of the page, and which ones keep something. */
function useKeptRows() {
  const [all] = useState(() => new Map<string, Kept>())
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())
  const keptOf = useCallback(
    (id: string) => {
      const kept = all.get(id) ?? {
        values: new Map(),
        onChange: () => setTouched((before) => (before.has(id) ? before : new Set(before).add(id))),
      }
      all.set(id, kept)
      return kept
    },
    [all],
  )
  return { keptOf, touched }
}

/** So much of what was before stays in sight over it. */
const BEFORE = 72
/** And so much of the view a long message takes at most: of a longer one the end is seen. */
const MOST = 0.5

const rowIn = (view: Element, id: string) => view.querySelector(`[data-row="${CSS.escape(id)}"]`)

function rowBefore(view: Element, row: Element): Element | undefined {
  const drawn = [...view.querySelectorAll("[data-row]")]
  return drawn[drawn.indexOf(row) - 1]
}

/** How much is in sight over the row of what was said before it, which begins with the row `said`. */
function seenOver(row: Element, view: Element, start: HTMLElement | null, said: string | undefined): number {
  if (said === undefined) return 0
  const top = view.getBoundingClientRect().top + (start?.offsetHeight ?? 0)
  // Without its row it begins further up.
  const from = rowIn(view, said)?.getBoundingClientRect().top ?? top
  return row.getBoundingClientRect().top - leftOf(row) - Math.max(top, from)
}

/** How high the view is, or will be once the keyboard is gone. */
const withoutKeys = (view: HTMLElement) => view.clientHeight + getKeyboardState().lift

/** The room under that message. Undefined: its row is not drawn. */
function roomFor(
  said: Topmost | undefined,
  view: HTMLElement,
  content: HTMLElement | null,
  start: HTMLElement | null,
  end: HTMLElement | null,
) {
  const row = said && rowIn(view, said.id)
  return row && content ? roomUnder(row, content, Math.min(said.tall, withoutKeys(view)), start, end) : undefined
}

/**
 * As high as it takes for the row to be at the top when the talk is at its end. Returns how far down the view that is.
 * `tall`: the view without a keyboard.
 */
function roomUnder(
  row: Element,
  content: HTMLElement,
  tall: number,
  start: HTMLElement | null,
  end: HTMLElement | null,
) {
  const said = (row.querySelector('[data-slot="message-content"]') ?? row).getBoundingClientRect()
  // After a pause its time stands over it, and is a part of it: what was before is seen over that.
  const time = row.querySelector('[data-slot="time-mark"]')?.getBoundingClientRect().height ?? 0
  const covered = start?.offsetHeight ?? 0
  const free = tall - covered - (end?.offsetHeight ?? 0)
  const top = covered + Math.min(BEFORE + time, BEFORE + free * MOST - said.height)
  // One that waited may be on its way from there (`FromWaiting`).
  giveScreenful(content, said.top - leftOf(row) - content.getBoundingClientRect().top - top)
  return top
}
