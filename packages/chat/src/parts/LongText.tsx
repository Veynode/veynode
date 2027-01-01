import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  useIsMobile,
} from "@veynode/ui"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { useKept } from "./kept"

/**
 * What is to be read before an answer: its first lines in the card. All of it opens where it is, and on a phone in a
 * dialog with the answers under it, so that the talk does not grow by screens.
 */
export function LongText({
  name,
  title,
  note,
  answers,
  children,
}: {
  /** Which text it is: one that was opened in place stays open. */
  name: string
  title: string
  /** What the card says in a line of its own, to know before a yes. */
  note?: string
  answers?: ReactNode
  children: ReactNode
}) {
  const [isOpen, setOpen] = useState(false)
  const phone = useIsMobile()
  const [all, setAll] = useKept(`${name} all`, false)
  const inPlace = all && !phone
  const [isLong, setLong] = useState(all)
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = body.current!
    if (inPlace) return
    const read = () => setLong(element.scrollHeight > element.clientHeight + 1)
    read()
    const observer = new ResizeObserver(read)
    for (const part of [element, ...element.children]) observer.observe(part)
    return () => observer.disconnect()
  }, [children, inPlace])
  return (
    <div data-slot="long-text" data-cut={isLong && !inPlace ? "" : undefined}>
      <div ref={body} data-slot="long-text-body" data-all={inPlace ? "" : undefined}>
        {children}
      </div>
      {isLong && (
        <button
          type="button"
          aria-haspopup={phone ? "dialog" : undefined}
          aria-expanded={phone ? undefined : all}
          onClick={() => (phone ? setOpen(true) : setAll(!all))}
        >
          {inPlace ? "Show less" : "Show all"}
        </button>
      )}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="gap-3">
          <DialogHeader>
            <DialogTitle className="pr-10">{title}</DialogTitle>
            {note && <DialogDescription>{note}</DialogDescription>}
          </DialogHeader>
          {/* In focus first, so that no key answers before it was read. */}
          <DialogScroll tabIndex={0} className="mb-0 pb-0 outline-none in-data-[slot=dialog-content]:max-h-[55dvh]">
            {children}
          </DialogScroll>
          {/* An answer is the end of the dialog too: the card may stay, with what was said. */}
          <div className="contents" onClick={() => setOpen(false)}>
            {answers}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
