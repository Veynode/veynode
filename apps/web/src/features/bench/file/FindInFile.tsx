import { bringPlace, uncovered, useGoTo } from "@veynode/chat"
import { folded } from "@veynode/protocol/search"
import { DRAWN_AHEAD, type VirtualListHandle } from "@veynode/virtual-list"
import { Button, Input } from "@veynode/ui"
import { ReplaceIcon } from "lucide-react"
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react"

import { FindBar } from "../../../shell/FindBar"
import { markWords, MOST, rangesIn } from "../../../shell/marks"
import { useKept } from "../../../shell/use-kept"
import { stepFrom } from "../chat/find-steps"
import { firstFrom, linesOf, type PlaceInFile, placesInFile } from "./places"

/** Until the person has stopped typing. */
const TYPING_MS = 150
const LINES = `[data-slot="code-text"]:not(${DRAWN_AHEAD})`
const PROSE = '[data-slot="file-prose"]'

const lineOf = (el: Element) => Number(el.closest<HTMLElement>("[data-no]")?.dataset.no)

/** Where the reader sees it from: what is under the words that are looked for was seen before they came. */
const topOf = (area: Element) => area.getBoundingClientRect().top

/** The first one from there on, or else from the start of the view, and else the first of all. */
function nextIn(ranges: Range[], top: number, from?: Range): number {
  const next = ranges.findIndex((range) =>
    from ? range.compareBoundaryPoints(Range.START_TO_START, from) >= 0 : range.getBoundingClientRect().bottom > top,
  )
  return Math.max(next, 0)
}

type FindInFileProps = {
  file: string
  /** Line by line, of which only those near the view are in the page. Else it is Markdown, all of it drawn. */
  showsLines: boolean
  /** What scrolls. */
  area: RefObject<HTMLElement | null>
  list: RefObject<VirtualListHandle | null>
  /** What was looked for goes along into another layout under this name. */
  keptAs: string
  /** Undefined: it was open already, in another layout. */
  asked: number | undefined
  /** The lines are a field, which has the focus next. */
  isEdited: boolean
  /** Only where the lines can take it. */
  onReplace?: ((places: PlaceInFile[], by: string) => void) | undefined
  /** `at`: the place it was at last, in lines. */
  onClose: (at?: PlaceInFile) => void
}

/**
 * What floats over the start of a text covers nothing for good: there is room above the first line to scroll to. What the
 * reader sees stays where it is.
 */
function useRoomAbove({
  area: areaRef,
  list,
  showsLines,
  isTwo,
}: Pick<FindInFileProps, "area" | "list" | "showsLines"> & { isTwo: boolean }) {
  useLayoutEffect(() => {
    const view = areaRef.current
    if (!view) return
    const change = (isThere: boolean) => {
      const top = topOf(view)
      const drawn = [...view.querySelectorAll(`[data-row]:not(${DRAWN_AHEAD})`)]
      const seen = drawn.find((row) => row.getBoundingClientRect().bottom > top) ?? view.firstElementChild
      const before = seen ? topOf(seen) : 0
      if (isThere) view.setAttribute("data-find-room", isTwo ? "two" : "")
      else view.removeAttribute("data-find-room")
      if (!seen) return
      const up = topOf(seen) - before
      const rows = list.current
      if (!rows) {
        view.scrollTop += up
        return
      }
      // It makes up for some of it by itself, a moment later, but not twice for what it holds.
      rows.hold(seen, up)
      requestAnimationFrame(() => requestAnimationFrame(() => rows.hold(null)))
    }
    change(true)
    return () => change(false)
  }, [areaRef, list, showsLines, isTwo])
}

/** Looks for these very letters in a file. In lines it goes by the text, and in Markdown by what is drawn of it. */
export function FindInFile({
  file,
  showsLines,
  area,
  list,
  keptAs,
  asked,
  isEdited,
  onReplace,
  onClose,
}: FindInFileProps) {
  useRoomAbove({ area, list, showsLines, isTwo: onReplace !== undefined })
  const [text, setText] = useKept(`find ${keptAs}`, "")
  const [settled, setSettled] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_MS)
    return () => clearTimeout(timer)
  }, [text])
  const sought = folded(settled)
  const searching = showsLines && !!sought
  const lines = useMemo(() => (searching ? linesOf(file) : []), [searching, file])
  const inLines = useMemo(() => (showsLines ? placesInFile(lines, sought) : undefined), [showsLines, lines, sought])
  /** How many there are in what is drawn of Markdown. */
  const [drawn, setDrawn] = useState(0)
  const count = inLines?.places.length ?? drawn
  const [found, setFound] = useKept<{ sought: string; index: number } | undefined>(`found ${keptAs}`, undefined)
  const chosen = found?.index ?? 0
  const setChosen = (index: number) => setFound({ sought, index })
  // The file may have changed.
  const at = Math.min(chosen, count - 1)

  const marking = useRef<ReturnType<typeof markWords>>(undefined)
  const inProse = () => {
    const prose = area.current?.querySelector(PROSE)
    return (prose && marking.current?.rangesOf(prose)) ?? []
  }
  const nowIn = useEffectEvent((row: Element) => {
    if (!inLines) return at
    const place = inLines.places[at]
    return place?.line === lineOf(row) && place.nth
  })
  const going = useGoTo({ area, list, align: "center" })
  /** Where it was last. With other letters it goes on from there. */
  const last = useRef<{ line: number; from: number } | Range>(undefined)
  const goTo = (index: number) => {
    setChosen(index)
    const place = inLines?.places[index]
    if (place) {
      last.current = place
      going.go(String(place.line), (row) => {
        const words = row.querySelector(LINES)
        return words ? rangesIn(words, [sought])[place.nth] : undefined
      })
      return
    }
    const range = inProse()[index]
    if (!range || !area.current) return
    last.current = range
    bringPlace(area.current, range)
  }

  /** At the place it was at, if that is still in view, or else at the start of what the reader sees. */
  const begin = useEffectEvent(() => {
    if (!area.current || inLines?.places.length === 0) return
    const { bottom } = uncovered(area.current)
    const top = topOf(area.current)
    const isSeen = (el: Element | Range) => {
      const box = el.getBoundingClientRect()
      return box.bottom > top && box.top < bottom
    }
    const before = last.current
    // It came along from another layout, where the reader had stepped to it. They may have scrolled on since: the file
    // is where it was left.
    const wasAt = (count: number) => !before && found?.sought === sought && chosen < count
    if (inLines) {
      if (wasAt(inLines.places.length)) {
        last.current = inLines.places[chosen]
        return
      }
      const seen = [...area.current.querySelectorAll(LINES)].filter(isSeen)
      const isThere = before && "line" in before && seen.some((row) => lineOf(row) === before.line)
      goTo(firstFrom(inLines.places, isThere ? before : { line: seen[0] ? lineOf(seen[0]) : 1, from: 0 }))
      return
    }
    const ranges = inProse()
    setDrawn(ranges.length)
    // Not drawn yet, or there are none.
    if (ranges.length === 0) return
    if (wasAt(ranges.length)) {
      last.current = ranges[chosen]
      return
    }
    goTo(nextIn(ranges, top, before instanceof Range && isSeen(before) ? before : undefined))
  })
  const [by, setBy] = useKept(`replace ${keptAs}`, "")
  /** It gets the focus after a replacement: with no more of them the buttons are disabled, and one with it loses it. */
  const byField = useRef<HTMLInputElement>(null)
  /** One was replaced: once the file is as it is now, the next one is shown. */
  const goesOn = useRef(false)
  const replace = () => {
    const place = settled === text ? inLines?.places[at] : undefined
    if (!place) return
    last.current = { line: place.line, from: place.from + by.length }
    goesOn.current = true
    onReplace?.([place], by)
    byField.current?.focus()
  }
  // Lines that came or went above it have moved it.
  const changed = useEffectEvent(() => {
    const before = last.current
    if (!inLines || !before || !("line" in before)) return
    const next = firstFrom(inLines.places, before)
    if (goesOn.current && inLines.places.length > 0) goTo(next)
    else setChosen(next)
    goesOn.current = false
  })
  useEffect(() => changed(), [inLines])
  /** The file as it was when these letters were typed. */
  const typedIn = useRef(file)
  const drawnAnew = useEffectEvent(() => {
    if (inLines || !area.current) return
    // It is drawn a moment after the letters were typed.
    if (drawn === 0 && file === typedIn.current) return begin()
    // It has changed by itself, and the reader stays where they are.
    const ranges = inProse()
    const before = last.current
    const isThere = before instanceof Range && before.startContainer.isConnected && !before.collapsed
    // The same ones, only drawn anew, as when code gets its colours.
    const isSame = !isThere && ranges.length === drawn
    const next = isSame ? Math.max(at, 0) : nextIn(ranges, topOf(area.current), isThere ? before : undefined)
    setDrawn(ranges.length)
    setChosen(next)
    last.current = ranges[next]
  })
  const typed = useEffectEvent(() => {
    typedIn.current = file
  })
  useEffect(() => {
    if (!area.current || !sought) return
    typed()
    const marks = markWords(
      area.current,
      showsLines ? LINES : PROSE,
      [sought],
      (row) => nowIn(row),
      () => drawnAnew(),
    )
    marking.current = marks
    begin()
    return () => marks.stop()
  }, [area, showsLines, sought])
  useEffect(() => marking.current?.renew(), [at, inLines])

  return (
    <div className="absolute top-2 right-3 w-80 max-w-[calc(100%-24px)] max-md:right-[max(8px,var(--stack-inset-right,0px))] max-md:left-2 max-md:w-auto max-md:max-w-none">
      <FindBar
        look="float"
        label="Find in file"
        text={text}
        onText={setText}
        found={sought ? { count, at: at + 1, more: inLines?.more ?? count >= MOST } : undefined}
        onStep={(by) => {
          if (settled !== text) setSettled(text)
          else if (count > 0) goTo(stepFrom(count, at, by))
        }}
        onClose={() => onClose(inLines?.places[at])}
        asked={asked}
        passesFocus={isEdited}
      />
      {onReplace && (
        <form
          className="mt-1 flex h-10 items-center gap-1 rounded-(--corner-panel) bg-popover pr-1.5 pl-3 shadow-(--shadow-float)"
          onSubmit={(e) => {
            e.preventDefault()
            replace()
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || e.nativeEvent.isComposing) return
            e.preventDefault()
            onClose(inLines?.places[at])
          }}
        >
          <ReplaceIcon aria-hidden className="size-4 flex-none text-muted-foreground" />
          <Input
            ref={byField}
            data-bare=""
            autoComplete="off"
            spellCheck={false}
            aria-label="Replace with"
            placeholder="Replace with"
            className="flex-1 border-0 bg-transparent px-1.5 [--control:36px] md:text-sm"
            value={by}
            onChange={(e) => setBy(e.target.value)}
          />
          <Button type="submit" variant="ghost" size="sm" disabled={!sought || count === 0}>
            Replace
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            // Of more than are counted it would leave some out.
            disabled={!sought || count === 0 || settled !== text || inLines?.more === true}
            onClick={() => {
              if (inLines) onReplace(inLines.places, by)
              byField.current?.focus()
            }}
          >
            All
          </Button>
        </form>
      )}
    </div>
  )
}
