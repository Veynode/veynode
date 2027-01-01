import { Button } from "@veynode/ui"
import { VirtualList } from "@veynode/virtual-list"
import { MinusIcon, PlusIcon } from "lucide-react"
import { type PDFDocumentProxy, TextLayer } from "pdfjs-dist/legacy/build/pdf.mjs"
import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { Source } from "../../../../data/media"
import { openPdf, whyNot } from "./pdf"

import "./pdf.css"

/** Around a page, in px. */
const BESIDE = 12
/** On a wide screen a page is no wider than one reads it. */
const MOST_WIDE = 860
/** A phone draws nothing on a larger canvas. */
const MOST_PIXELS = 12_000_000
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]

type Place = {
  zoom: number
  /** The page at the top, and how much of its height is above that. */
  page: number
  above: number
  /** The height of that page for its width. */
  shape?: number
  /** What was in the middle, as a part of the width. */
  middle: number
}
/** Where each file was left, for as long as this page is there. */
const left = new Map<string, Place>()

type PdfFileProps = {
  source: Source
  /** What is there until its first page is known. */
  waits: ReactNode
  /** What is there when it cannot be read. */
  instead: (why: string) => ReactNode
}

/** All pages of a PDF, one below the other. */
export default function PdfFile({ source, waits, instead }: PdfFileProps) {
  // The height of a page for its width: of the first one, until another is seen.
  const [open, setOpen] = useState<{ pdf: PDFDocumentProxy; first: number }>()
  const [error, setError] = useState<Error>()
  const read = useEffectEvent(() => source)
  useEffect(() => {
    let isOver = false
    const fail = (error: Error) => {
      if (!isOver) setError(error)
    }
    const task = openPdf(read(), fail)
    task.promise
      .then(async (pdf) => {
        const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 })
        if (isOver) return
        setError(undefined)
        setOpen({ pdf, first: height / width })
      })
      .catch(fail)
    return () => {
      isOver = true
      void task.destroy()
    }
  }, [source.key, source.version])
  if (error) return instead(whyNot(error))
  if (!open) return waits
  return <Pages {...open} keptAs={source.key} />
}

function Pages({ pdf, first, keptAs }: { pdf: PDFDocumentProxy; first: number; keptAs: string }) {
  const [before] = useState(() => left.get(keptAs))
  const area = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  const [zoom, setZoom] = useState(before?.zoom ?? 1)
  const [at, setAt] = useState(Math.min(before?.page ?? 1, pdf.numPages))
  const [shapes, setShapes] = useState<ReadonlyMap<number, number>>(
    () => new Map(before?.shape ? [[before.page, before.shape]] : []),
  )
  useLayoutEffect(() => {
    const sizes = new ResizeObserver(() => setRoom(area.current!.clientWidth))
    sizes.observe(area.current!)
    return () => sizes.disconnect()
  }, [])
  const width = Math.round(Math.min(room - 2 * BESIDE, MOST_WIDE) * zoom)
  const wide = Math.max(room, width + 2 * BESIDE)
  const note = (now: Partial<Place>) =>
    left.set(keptAs, { ...(left.get(keptAs) ?? { zoom, page: 1, above: 0, middle: 0.5 }), ...now })
  // What was in the middle stays there. How far down it is the list knows.
  // By what was noted: in a narrower page the browser has moved it by now.
  useLayoutEffect(() => {
    const { middle = 0.5 } = left.get(keptAs) ?? {}
    area.current!.scrollLeft = middle * wide - area.current!.clientWidth / 2
  }, [wide, room, keptAs])
  // Moving the page counter must not rebuild the whole document.
  const pages = useMemo(
    () =>
      Array.from({ length: width > 0 ? pdf.numPages : 0 }, (_, i) => ({
        id: i + 1,
        width,
        height: Math.round(width * (shapes.get(i + 1) ?? first)),
      })),
    [pdf.numPages, width, shapes, first],
  )
  const see = () => {
    const { top, height } = area.current!.getBoundingClientRect()
    const middle = top + height / 2
    let last = 1
    for (const page of area.current!.querySelectorAll<HTMLElement>("[data-page]")) {
      if (page.getBoundingClientRect().top <= middle) last = Math.max(last, Number(page.dataset.page))
    }
    setAt(last)
    const { scrollLeft, clientWidth, scrollWidth } = area.current!
    // In a wider view the browser may have moved it.
    if (clientWidth > 0 && clientWidth === room) note({ middle: (scrollLeft + clientWidth / 2) / scrollWidth })
  }
  const step = (by: 1 | -1) => {
    const next = ZOOMS[ZOOMS.indexOf(zoom) + by] ?? zoom
    setZoom(next)
    note({ zoom: next })
  }
  const heightOf = (page: number) => pages[page - 1]?.height ?? 1
  return (
    <div data-slot="pdf" data-safe-box="">
      <div ref={area} data-part="area" tabIndex={0} aria-label="Pages" onScroll={see}>
        {width > 0 && (
          <div style={{ width: wide }}>
            <VirtualList
              items={pages}
              height={({ height }) => height}
              gap={BESIDE}
              defaultPosition={before && { key: before.page, top: -before.above * heightOf(before.page) }}
              onPositionChange={(to) =>
                note(
                  to
                    ? {
                        page: Number(to.key),
                        above: -to.top / heightOf(Number(to.key)),
                        shape: shapes.get(Number(to.key)) ?? first,
                      }
                    : { page: 1, above: 0, shape: first },
                )
              }
            >
              {(page) => (
                <Page
                  pdf={pdf}
                  no={page.id}
                  width={page.width}
                  height={page.height}
                  onShape={(shape) => {
                    // Rounded, each would be told again.
                    if (shape !== (shapes.get(page.id) ?? first)) setShapes((now) => new Map(now).set(page.id, shape))
                  }}
                />
              )}
            </VirtualList>
          </div>
        )}
      </div>
      <div data-part="tools">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Smaller"
          title="Smaller"
          disabled={zoom === ZOOMS[0]}
          onClick={() => step(-1)}
        >
          <MinusIcon />
        </Button>
        <span>
          {at} of {pdf.numPages}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Larger"
          title="Larger"
          disabled={zoom === ZOOMS.at(-1)}
          onClick={() => step(1)}
        >
          <PlusIcon />
        </Button>
      </div>
    </div>
  )
}

type PageProps = {
  pdf: PDFDocumentProxy
  no: number
  width: number
  height: number
  onShape: (shape: number) => void
}

function Page({ pdf, no, width, height, onShape }: PageProps) {
  const paper = useRef<HTMLDivElement>(null)
  const tell = useEffectEvent(onShape)
  useEffect(() => {
    let stop = () => {}
    let isOver = false
    const draw = async () => {
      const page = await pdf.getPage(no)
      if (isOver) return
      const own = page.getViewport({ scale: 1 })
      tell(own.height / own.width)
      const viewport = page.getViewport({ scale: width / own.width })
      const sharp = Math.min(devicePixelRatio, Math.sqrt(MOST_PIXELS / (viewport.width * viewport.height)))
      const canvas = document.createElement("canvas")
      canvas.width = Math.floor(viewport.width * sharp)
      canvas.height = Math.floor(viewport.height * sharp)
      try {
        const drawing = page.render({ canvas, viewport, transform: [sharp, 0, 0, sharp, 0, 0] })
        stop = () => drawing.cancel()
        await drawing.promise
        if (isOver) return
        // Only open the text stream once the layer can consume and cancel it.
        const text = document.createElement("div")
        text.dataset.part = "text"
        text.style.setProperty("--total-scale-factor", String(viewport.scale))
        const words = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport })
        stop = () => words.cancel()
        // In another size the one before is there until now.
        show(paper.current!, canvas, text)
        await words.render()
      } finally {
        // An interrupted draw never reached show(), so the next page cannot release it.
        if (!canvas.parentNode) canvas.width = canvas.height = 0
      }
    }
    // What did not come of the file is told by who reads it. A page that cannot be drawn stays white.
    draw().catch(() => {})
    return () => {
      isOver = true
      stop()
    }
  }, [pdf, no, width])
  useEffect(() => {
    const own = paper.current!
    // A phone keeps the memory of a canvas for long.
    return () => show(own)
  }, [])
  return <div ref={paper} data-page={no} role="group" aria-label={`Page ${no}`} style={{ width, height }} />
}

function show(paper: HTMLElement, ...what: HTMLElement[]) {
  const before = paper.querySelector("canvas")
  paper.replaceChildren(...what)
  if (before) before.width = before.height = 0
}
