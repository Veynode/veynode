import type { AppNote } from "@veynode/protocol"
import { Dialog, DialogContent, DialogHeader, DialogTitle, Popover, PopoverContent, useIsMobile } from "@veynode/ui"
import { XIcon } from "lucide-react"
import { type MouseEvent, use, useLayoutEffect, useRef, useState } from "react"

import { AppIconContext, useElsewhere } from "../apps/AppCard"
import { useChatRoom } from "../room/context"

export type SharedNotesProps = {
  notes: AppNote[]
  onForget?: ((appId: string) => void) | undefined
}

/**
 * What the Apps tell the agent with the next message, such as what the person has chosen there: a line for each, and
 * not a card as a file has, since nobody attached it. Pressed, it shows the words that the agent gets.
 */
export function SharedNotes({ notes, onForget }: SharedNotesProps) {
  if (notes.length === 0) return null
  return (
    <ul data-slot="shared-notes">
      {notes.map((note) => (
        <SharedNote key={note.appId} note={note} onForget={onForget && (() => onForget(note.appId))} />
      ))}
    </ul>
  )
}

function SharedNote({ note, onForget }: { note: AppNote; onForget: (() => void) | undefined }) {
  const { title, server, text } = note
  const phone = useIsMobile()
  const button = useRef<HTMLButtonElement>(null)
  const itself = useRef<HTMLLIElement>(null)
  const room = useChatRoom()
  const [open, setOpen] = useState(false)
  // With a message it becomes a card of that (transcript/lift.ts), from where it is seen last.
  useLayoutEffect(() => {
    const li = itself.current
    return () => {
      if (!li) return
      const line = li.cloneNode(true) as HTMLElement
      room?.leaving.current?.notes.push({ box: li.getBoundingClientRect(), name: title, line })
    }
  }, [room, title])
  const icon = use(AppIconContext)(server, 16)
  const where = useElsewhere()(server)
  const heading = `${title} tells the agent`
  const line = (
    <>
      {icon}
      <span>What you do in</span>
      <b>{where === undefined ? title : `${title} on ${where}`}</b>
      <span>goes with your message</span>
    </>
  )
  const said = <p data-slot="shared-note-text">{text}</p>
  return (
    <li ref={itself}>
      {/* A node from before does not say what it is. */}
      {text ? (
        <button
          ref={button}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onMouseDown={keepWriting}
          onClick={() => setOpen(!open)}
        >
          {line}
        </button>
      ) : (
        <div>{line}</div>
      )}
      <button
        type="button"
        data-slot="shared-note-remove"
        aria-label={`Leave out ${title}`}
        onMouseDown={keepWriting}
        onClick={onForget}
      >
        <XIcon className="size-3.5" />
      </button>
      {phone ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="gap-3">
            <DialogHeader>
              <DialogTitle>{heading}</DialogTitle>
            </DialogHeader>
            {said}
          </DialogContent>
        </Dialog>
      ) : (
        <Popover
          open={open}
          onOpenChange={(to, { event }) => {
            // The button closes it by itself.
            if (to || !button.current?.contains(event.target as Node | null)) setOpen(to)
          }}
        >
          <PopoverContent
            anchor={button}
            side="top"
            align="start"
            aria-label={heading}
            className="max-h-[min(20rem,var(--available-height))] w-[360px] max-w-(--available-width) overflow-y-auto"
          >
            <h2 className="pb-1 text-xs font-medium text-muted-foreground">{heading}</h2>
            {said}
          </PopoverContent>
        </Popover>
      )}
    </li>
  )
}

/** Whoever is writing goes on. */
const keepWriting = (event: MouseEvent) => event.preventDefault()
