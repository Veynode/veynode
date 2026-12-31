import type { Entry } from "@veynode/navigation"
import { useAtom } from "jotai"
import {
  createContext,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"

import { Divider } from "./Divider"
import { savedAtom } from "./use-saved"

/** The bench's share of the sheet. */
const SHARE = 0.5
const sharesAtom = savedAtom("bench-share", (saved): Record<string, unknown> =>
  saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Record<string, unknown>) : {},
)
/** The least each side keeps, in px. Both together are the `@min-[720px]` below. */
const LEAST = 360
/** The least of a bench with so many panes side by side, and the lines between them. It says so with `data-columns`. */
const leastOf = (columns: number) => columns * (LEAST + 1) - 1
/** The least height of a pane, its tabs included. */
export const LEAST_HEIGHT = 160
export const LEAST_WIDTH = LEAST
/** The least height of the chat over a pane, in px. */
const LEAST_CHAT = 320

/** As wide as the bench beside a page. */
const WIDTH = "@min-[720px]:w-[clamp(var(--least),var(--bench),calc(100cqw-360px))]"
const benchOf = (share: number) => ({ "--bench": `${share * 100}cqw` }) as CSSProperties

/** `below`: whether a pane can stand under the chat. */
type Room = { columns: number; rows: number; below: boolean }

/**
 * How many panes of a bench there is room for in the sheet around this, side by side and one above the other. Undefined
 * until it was measured, which is before anything is seen: panes drawn by a guess would glide from there to their place.
 * `isAlone`: they are the page itself, with no chat beside them.
 */
export function useRoom(inside: RefObject<HTMLElement | null>, isAlone = false): Room | undefined {
  const [room, setRoom] = useState<Room>()
  useLayoutEffect(() => {
    const sheet = inside.current?.closest<HTMLElement>("[data-sheet]")
    if (!sheet) return setRoom({ columns: 1, rows: 1, below: false })
    const read = () => {
      const columns = Math.max(1, Math.floor((sheet.clientWidth + 1 - (isAlone ? 0 : LEAST + 1)) / (LEAST + 1)))
      const rows = Math.max(1, Math.floor((sheet.clientHeight + 1) / (LEAST_HEIGHT + 1)))
      setRoom((now) => {
        const isHigh = sheet.clientHeight >= LEAST_CHAT + LEAST_HEIGHT
        // The keyboard takes no pane away: it may be typing into that one.
        const stays = now?.below && document.documentElement.hasAttribute("data-keyboard")
        const below = !isAlone && sheet.clientWidth >= 2 * LEAST && (isHigh || Boolean(stays))
        return now?.columns === columns && now.rows === rows && now.below === below ? now : { columns, rows, below }
      })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(sheet)
    return () => observer.disconnect()
  }, [inside, isAlone])
  return room
}

/**
 * The bench as it is drawn. Opened or closed beside a page that stays, it slides, and one that was closed is
 * drawn until it is out. Another page, and the first one, have their bench or have none: nothing moves.
 */
function useSlide(page: string | undefined, bench: ReactNode) {
  const panel = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  /** The bench that was there last, drawn while it slides out. */
  const [last, setLast] = useState(bench)
  if (bench && bench !== last) setLast(bench)
  const open = Boolean(bench)
  const [slide, setSlide] = useState({ page, open, moves: false })
  if (slide.page !== page || slide.open !== open) setSlide({ page, open, moves: slide.page === page })
  useLayoutEffect(() => {
    if (!slide.moves) return
    let current = true
    const settle = () => current && setSlide((now) => ({ ...now, moves: false }))
    // In the next frame: the bench draws what is under the chat only once it was measured.
    const frame = requestAnimationFrame(() => {
      // None where it does not slide: without room for both, or with less motion.
      const running = [panel.current, ...(host?.children ?? [])].flatMap((part) => part?.getAnimations() ?? [])
      if (running.length === 0) settle()
      else void Promise.allSettled(running.map(({ finished }) => finished)).then(settle)
    })
    return () => {
      current = false
      cancelAnimationFrame(frame)
    }
  }, [slide, host])
  return {
    panel,
    host,
    setHost,
    open,
    moves: slide.moves,
    drawn: open ? bench : slide.moves ? last : undefined,
  }
}

/** Where the bench draws what it has under the chat. */
const BelowContext = createContext<HTMLElement | null>(null)
export const useBelowHost = () => useContext(BelowContext)

/** A part of the bench that stands under the chat, with the line over it, which is dragged. */
export function Below({
  share,
  onShare,
  onReset,
  children,
}: {
  share: number
  onShare: (share: number) => void
  onReset: () => void
  children: ReactNode
}) {
  const host = useBelowHost()
  const box = useRef<HTMLDivElement>(null)
  const heightOf = (value: number) => `clamp(${LEAST_HEIGHT}px, ${value * 100}cqh, calc(100cqh - ${LEAST_CHAT}px))`
  if (!host) return null
  return createPortal(
    <>
      <Divider
        label="Resize the part below the chat"
        upright={false}
        shareAt={({ clientY }) => {
          const sheet = host.closest("[data-sheet]")?.getBoundingClientRect()
          if (!sheet) return undefined
          const most = Math.max(LEAST_HEIGHT, sheet.height - LEAST_CHAT)
          return Math.max(LEAST_HEIGHT, Math.min(most, sheet.bottom - clientY)) / sheet.height
        }}
        onDraw={(value) => {
          for (const part of [box.current, box.current?.firstElementChild as HTMLElement | null | undefined])
            if (part) part.style.height = heightOf(value)
        }}
        onShare={onShare}
        onReset={onReset}
      />
      <div
        ref={box}
        data-below=""
        style={{ height: heightOf(share) }}
        className="relative flex-none overflow-clip bg-background duration-(--dur-glide) ease-(--ease-out) [--stack-inset-top:0px] in-data-closing:h-0! in-data-moves:transition-[height] motion-reduce:transition-none! in-data-moves:starting:h-0!"
      >
        {/* As high as it will be from the start, as the bench is as wide. */}
        <div data-below-room="" style={{ height: heightOf(share) }} className="flex">
          {children}
        </div>
      </div>
    </>,
    host,
  )
}

/**
 * The sheet of a wide screen: the page, and beside it the bench when one is open. The line between
 * them is dragged. A part of the bench can stand under the page (`Below`). Without room for both the bench stands in for the page, which stays as it is under it.
 * `page` says which page `main` is. A bench that is all there is (`data-only-tabs`) has the whole width, under the title.
 */
export function Sheet({ page, main, bench }: { page: Entry | undefined; main: ReactNode; bench: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  const sessionId = page?.params.sessionId
  const [shares, setShares] = useAtom(sharesAtom)
  const saved = sessionId && shares[sessionId]
  const share = typeof saved === "number" && saved > 0 && saved < 1 ? saved : SHARE
  const setShare = (value: number) => {
    if (!sessionId) return
    const next = { ...shares }
    if (value === SHARE) delete next[sessionId]
    else next[sessionId] = value
    setShares(next)
  }
  const { panel, host, setHost, open, moves, drawn } = useSlide(page?.key, bench)
  const fit = (value: number) => {
    const width = sheet.current?.offsetWidth ?? LEAST * 2
    const columns = panel.current?.querySelector<HTMLElement>("[data-columns]")?.dataset.columns
    const least = leastOf(Number(columns ?? 1))
    return Math.max(least / width, Math.min(1 - LEAST / width, value))
  }
  const width = benchOf(share)
  /** On the two that are as wide as that: nothing hands it down (app.css). */
  const draw = (value: number) => {
    for (const part of [panel.current, panel.current?.firstElementChild as HTMLElement | null | undefined])
      part?.style.setProperty("--bench", `${value * 100}cqw`)
  }
  return (
    <div
      ref={sheet}
      data-sheet=""
      // Clipped, not hidden: what takes the focus while it is still outside must not scroll the sheet.
      className="group/sheet [container:sheet/size] relative flex h-full has-[[data-only-tabs]]:flex-col min-h-0 w-full overflow-clip"
    >
      <div
        data-main=""
        className={`relative min-w-0 flex-1 ${drawn ? "hidden @min-[720px]:flex" : "flex"} flex-col group-has-[[data-only-tabs]]/sheet:flex! group-has-[[data-only-tabs]]/sheet:flex-none! group-has-[[data-only-tabs]]/sheet:h-[calc(var(--title-bar)+var(--stack-inset-top,0px)+1px)]`}
      >
        <div className="relative flex min-h-0 flex-1 has-[+*>[data-below]]:[--stack-inset-bottom:0px]">{main}</div>
        <div
          ref={setHost}
          className="contents"
          data-moves={moves ? "" : undefined}
          data-closing={moves && !open ? "" : undefined}
        />
      </div>
      {drawn && (
        <>
          <Divider
            label="Resize bench"
            upright
            className="hidden @min-[720px]:block has-[+*_[data-only-below]]:hidden! has-[+*_[data-only-tabs]]:hidden!"
            shareAt={({ clientX }) => {
              if (!sheet.current) return undefined
              const { right, width } = sheet.current.getBoundingClientRect()
              return fit((right - clientX) / width)
            }}
            onDraw={draw}
            onShare={setShare}
            onReset={() => setShare(SHARE)}
          />
          {/* Kept to the room there is: the share may have been set in a wider window. */}
          <div
            ref={panel}
            data-beside=""
            data-moves={moves ? "" : undefined}
            style={width}
            className={`relative min-w-0 flex-1 has-[[data-only-below]]:w-0! has-[[data-only-tabs]]:min-h-0 has-[[data-only-tabs]]:[--stack-inset-top:0px] has-[[data-only-tabs]]:w-full! has-[[data-only-tabs]]:flex-1! [--least:360px] has-[[data-columns='2']]:[--least:721px] has-[[data-columns='3']]:[--least:1082px] has-[[data-columns='4']]:[--least:1443px] @min-[720px]:flex-none ${open ? WIDTH : "@min-[720px]:w-0"} ${moves ? "duration-(--dur-glide) ease-(--ease-out) motion-reduce:transition-none @min-[720px]:transition-[width] @min-[720px]:starting:w-0" : ""}`}
          >
            {/* As wide as it will be from the start, so that nothing in it is laid out again on the way. */}
            <div style={width} className={`h-full has-[[data-only-tabs]]:w-full! ${WIDTH}`}>
              <BelowContext value={host}>{drawn}</BelowContext>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
