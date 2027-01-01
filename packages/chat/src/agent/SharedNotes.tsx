import type { AppNote } from "@veynode/protocol"
import { XIcon } from "lucide-react"
import { use, useLayoutEffect, useRef, useState } from "react"

import { AppIconContext, useElsewhere } from "../apps/AppCard"
import { keepWriting, Unfolded } from "../parts/Unfolded"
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
  const line = (
    <>
      {icon}
      <span>What you do in</span>
      <b>{where === undefined ? title : `${title} on ${where}`}</b>
      <span>goes with your message</span>
    </>
  )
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
      <Unfolded button={button} open={open} setOpen={setOpen} title={`${title} tells the agent`}>
        <p data-slot="shared-note-text">{text}</p>
      </Unfolded>
    </li>
  )
}
