import type { VirtualListHandle, VirtualListPosition } from "@veynode/virtual-list"
import { CodeEditor, type CodeEditorHandle, type CodeField, useMediaQuery } from "@veynode/ui"
import { lazy, type RefObject, Suspense, useEffect, useEffectEvent, useImperativeHandle } from "react"

const loadDesk = () => import("@veynode/ui/code-desk")
const CodeDesk = lazy(async () => ({ default: (await loadDesk()).CodeDesk }))
/** With a finger the field is the system's own, with its keyboard and its handles. */
const FINGER = "(pointer: coarse)"
/** Before somebody writes, so that they need not wait for it. */
export const prepareToWrite = () => {
  if (!matchMedia(FINGER).matches) void loadDesk().catch(() => {})
}

import { areKeysComing, useFocusesUnasked } from "../../../shell/keys-free"

type EditFileProps = {
  path: string
  text: string
  /** What scrolls. */
  area: RefObject<HTMLDivElement | null>
  /** For what is looked for in it. */
  list: RefObject<VirtualListHandle | null>
  field: RefObject<CodeField | null>
  /** What can be done with the lines from outside. */
  lines: RefObject<CodeEditorHandle | null>
  /** They want to go to a line, by its number. */
  onLine: () => void
  /** Where it was left, or read. Asked as it opens: an element that was made earlier would have an old place. */
  placeNow: () => VirtualListPosition | undefined
  onPlace: (place: VirtualListPosition) => void
  onChange: (text: string) => void
  onSave: () => void
}

/** Whether the editor has what can replace and go to a line: with a finger it has not. */
export const useHasDesk = () => !useMediaQuery(FINGER)

/** A text to write in. */
export function EditFile({ path, text, area, list, field, lines, placeNow, onPlace, onLine, ...on }: EditFileProps) {
  const focuses = useFocusesUnasked()
  const byFinger = useMediaQuery(FINGER)
  const place = placeNow()
  useImperativeHandle(list, () => {
    const by = (px: number) => {
      if (area.current) area.current.scrollTop += px
    }
    return {
      scrollTo: (line) => {
        const view = area.current
        if (view) view.scrollTop = (lines.current?.topOf(Number(line)) ?? 0) - view.clientHeight / 3
      },
      scrollToEnd: () => by(area.current?.scrollHeight ?? 0),
      hold: (element, up = 0) => element && by(up),
    }
  }, [area, lines])
  // With a finger the person first taps where they want to write.
  const begin = () => {
    if (!focuses || !field.current || areKeysComing()) return
    const at = place ? text.split("\n", Number(place.key) - 1).join("\n").length + (Number(place.key) > 1 ? 1 : 0) : 0
    field.current.focus({ preventScroll: true })
    field.current.setSelectionRange(at, at)
  }
  // What comes or goes over it, such as the word that somebody else changed the file, leaves the lines where they are.
  useEffect(() => {
    const view = area.current!
    const topOf = () => (view.offsetParent as HTMLElement | null)?.offsetTop ?? 0
    let top = topOf()
    const observer = new ResizeObserver(() => {
      if (view.clientHeight === 0) return
      view.scrollTop += topOf() - top
      top = topOf()
    })
    observer.observe(view)
    return () => observer.disconnect()
  }, [area])
  const written = {
    ...{ ref: field, handle: lines, label: "File", path, value: text, ...on },
    place: place && { line: Number(place.key), top: place.top },
    onPlace: ({ line, top }: { line: number; top: number }) => onPlace({ key: String(line), top }),
  }
  return (
    <div
      ref={area}
      data-slot="code-scroll"
      // Down through the lines the keyboard stays, as in a field that scrolls by itself.
      data-keyboard-text=""
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      {byFinger ? (
        <>
          <CodeEditor {...written} />
          <Begin onBegin={begin} />
        </>
      ) : (
        // The same lines meanwhile.
        <Suspense fallback={<CodeEditor {...written} />}>
          <CodeDesk {...written} onLine={onLine} />
          <Begin onBegin={begin} />
        </Suspense>
      )}
    </div>
  )
}

/** Once what is before it is there. */
function Begin({ onBegin }: { onBegin: () => void }) {
  const begin = useEffectEvent(onBegin)
  useEffect(() => begin(), [])
  return null
}
