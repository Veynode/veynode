import {
  FileRow,
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceLine,
  TraceSpark,
  TraceTitle,
  useDeferredRow,
  useRise,
} from "@veynode/ui"
import { type ReactNode, type RefObject, use, useLayoutEffect, useMemo, useRef, useState } from "react"

import { Counts } from "../parts/Counts"
import { Elapsed } from "../parts/Elapsed"
import { useLineTab } from "../parts/in-dialog"
import { KeptContext, useKept } from "../parts/kept"
import { FileChange } from "./FileChange"
import type { Row } from "./rows"
import { editIn, filesOf, linesOf, nowOf, runs, shorten, type Step, type StepLine, summaryOf, wordsOf } from "./steps"
import { ThinkingContext } from "./thinking"
import { isWorkflow } from "./timeline"
import { useQuiet } from "./use-quiet"

/**
 * All an agent did between two of its messages, as one line: what it is at while it works, then what it did. Between two
 * steps it says there that it thinks, once the last one could be read. It opens to a card with a cell for each step, where
 * a file that was changed more than once is there once.
 */
export function StepRun({
  id,
  steps,
  live,
  still,
  cwd,
  onSteps,
  children,
}: {
  id: string
  steps: Step[]
  /** More may come. */
  live: boolean
  /** None of them runs, and the turn goes on: when the last thing came. */
  still: number | undefined
  cwd: string
  /** It opens in a dialog and not here: see `AgentTranscript`. */
  onSteps?: ((line: string) => void) | undefined
  /** Draws a step that is no change to a file. */
  children: (step: Step) => ReactNode
}) {
  const [chosen, setOpen] = useKept(`${id} steps`, false)
  const open = chosen && !onSteps
  const files = useMemo(() => (live && !open ? [] : filesOf(steps)), [live, open, steps])
  const running = steps.some(runs)
  const { words, brief, since, failed } = useRunWords({ steps, live, still, cwd })
  const title = useRise(words, live)
  const line = useRef<HTMLDivElement>(null)
  const short = useIsCut(line, title, words, brief !== undefined && brief !== words)
  return (
    <div ref={line} data-slot="step-run" className="flex w-full max-w-2xl min-w-0 flex-col wrap-break-word">
      <Trace>
        <TraceCollapsible open={open} onOpenChange={onSteps ? () => onSteps(id) : setOpen}>
          <div data-fold-row="" className="flex min-w-0 items-center gap-1.5">
            <TraceCollapsibleTrigger tabIndex={-1} dialog={onSteps !== undefined}>
              <TraceLine {...((running || still !== undefined) && { status: "running" as const })}>
                {live && <TraceSpark />}
                <TraceTitle ref={title}>{short ? brief : words}</TraceTitle>
                {/* Open, the step that runs says it itself. */}
                {since !== undefined && !(open && running) && <Elapsed since={since} />}
                {!live && <Counts edits={files} />}
                {failed && <TraceDescription className="text-destructive">{failed}</TraceDescription>}
                {/* Without motion there is no light over the words. */}
                {running && <TraceDescription className="hidden motion-reduce:inline">Running</TraceDescription>}
              </TraceLine>
            </TraceCollapsibleTrigger>
          </div>
          {/* The panel has it until it is shut, so that there is something to roll up. */}
          <TraceCollapsibleContent>
            <StepCard steps={steps} cwd={cwd} draw={children} />
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </div>
  )
}

/** A cell for each step. */
function StepCard({ steps, cwd, draw }: { steps: Step[]; cwd: string; draw: (step: Step) => ReactNode }) {
  return (
    <div data-slot="step-card">
      <StepLines lines={linesOf(steps)} cwd={cwd} draw={draw} />
    </div>
  )
}

/** What several steps say of themselves in one line: what goes on, and since when, or what was done. */
export function useRunWords({ steps, live, still, cwd }: Pick<Row, "live" | "still"> & { steps: Step[]; cwd: string }) {
  const { did, brief, failed } = useMemo(() => summaryOf(steps, cwd), [steps, cwd])
  const quiet = useQuiet(steps, still)
  const thinking = use(ThinkingContext)
  if (!live) return { words: did, brief, since: undefined, failed }
  const now = quiet === undefined ? nowOf(steps, cwd) : { words: undefined, since: quiet }
  return { words: now.words ?? thinking, brief: undefined, since: now.since, failed: undefined }
}

/** Whether `words` would be cut off in `title`, asked again as the `line` they are in gets another width. */
function useIsCut(
  line: RefObject<HTMLElement | null>,
  title: RefObject<HTMLElement | null>,
  words: string,
  asked: boolean,
): boolean {
  const [cut, setCut] = useState<string>()
  useLayoutEffect(() => {
    const el = title.current
    const row = line.current
    if (!asked || !el || !row) return setCut(undefined)
    // While the full title is in place, its overflow tells us how much wider the row
    // must be. A resize can then compare widths without changing any text.
    let needed = 0
    const check = () => {
      const width = row.clientWidth
      if (!width) return
      if (!needed && el.scrollWidth > el.clientWidth) needed = width + el.scrollWidth - el.clientWidth
      setCut(width < needed ? words : undefined)
    }
    check()
    const sized = new ResizeObserver(check)
    sized.observe(row)
    return () => sized.disconnect()
  }, [line, title, words, asked])
  return asked && cut === words
}

/** What tells a changed file from the others in its row. */
export const fileName = (path: string) => `file ${path}`

type StepLinesProps = { lines: StepLine[]; cwd: string; draw: (step: Step) => ReactNode }

/** The card and the dialog keep the same row identity and order. */
export function StepLines({ lines, cwd, draw }: StepLinesProps) {
  return lines.map((line, index) => (
    <Line key={line.step?.item.id ?? line.path} index={index} line={line} cwd={cwd} draw={draw} />
  ))
}

function Line({
  line,
  cwd,
  draw,
  index,
}: {
  index: number
  line: StepLine
  cwd: string
  draw: (step: Step) => ReactNode
}) {
  const kept = use(KeptContext)
  const tabIndex = useLineTab()
  if (line.step) {
    const { item, nested } = line.step
    if (
      item.kind === "tool" &&
      item.status === "completed" &&
      item.toolKind === "execute" &&
      !item.app &&
      !item.card &&
      !item.ask &&
      !isWorkflow(item) &&
      !nested.length
    ) {
      return (
        <CommandRow
          index={index}
          title={wordsOf(item, cwd)}
          tabIndex={tabIndex}
          open={!!kept?.values.get(`${item.id} open`)}
        >
          {draw(line.step)}
        </CommandRow>
      )
    }
    return draw(line.step)
  }
  const { path, calls } = line
  const name = fileName(path)
  const shown = shorten(path, cwd)
  return (
    <FileRow index={index} path={shown} open={!!kept?.values.get(name)} tabIndex={tabIndex}>
      <FileChange name={name} path={shown} calls={calls} editOf={editIn(path)} />
    </FileRow>
  )
}

/** A finished command is a single line until its output is opened. */
function CommandRow({
  index,
  title,
  tabIndex,
  open,
  children,
}: {
  index: number
  title: string
  tabIndex: number
  open: boolean
  children: ReactNode
}) {
  const deferred = useDeferredRow(index, open, '[data-slot="trace-collapsible-trigger"]')
  if (!deferred) return children
  return (
    <div data-slot="tool-step" ref={deferred.observe}>
      <button
        type="button"
        className="block w-full truncate text-left text-sm text-muted-foreground"
        tabIndex={tabIndex}
        onFocus={deferred.onFocus}
        onClick={deferred.onClick}
      >
        {title}
      </button>
    </div>
  )
}
