import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react"

import { ChatRoomContext, type ChatRoomContextValue } from "./context"
import { followComposer } from "./follow-composer"
import type { Leaving } from "./leaving"

export type ChatRoomProps = {
  /** The transcript: `Transcript`, or `AgentTranscript` for an agent. */
  children: ReactNode
  /** The composer (Composer), floated over the transcript's end. */
  composer: ReactNode
  /** Which chat it is, for who looks for something in it: `data-chat`. */
  chat?: string | undefined
  /** Where in a composer that was here before what is sent first comes out of: `leavingFrom`. */
  leaving?: Leaving | undefined
  /** The pane's colour, which the fade above the composer is painted in. Default: a page's. */
  fadeColor?: string | undefined
}

/**
 * A chat's room: the composer floats over the transcript, which runs on under it
 * and fades out just above it. The composer's height is handed to the transcript as
 * --composer-inset (its end padding, and where the scroll-to-end button sits). The room below the composer is in
 * that as a style, --composer-foot, and not as a measure: the keyboard and Safari's bars change it, and the
 * transcript has to know at once. --composer-lowered: how much of the foot is out of the pane for now, a style too.
 */
export function ChatRoom({ children, composer, chat, leaving: left, fadeColor }: ChatRoomProps) {
  const room = useRef<HTMLDivElement>(null)
  const compose = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const leaving = useRef<ChatRoomContextValue["leaving"]["current"]>(left)
  const height = useMemo(() => followComposer(room, compose), [])
  const context = useMemo(() => ({ editor, leaving, land: height.land }), [height])

  useLayoutEffect(() => {
    const box = compose.current
    if (!box) return
    height.fit()
    const observer = new ResizeObserver(height.follow)
    observer.observe(box)
    return () => {
      observer.disconnect()
      height.stop()
    }
  }, [height])

  return (
    <ChatRoomContext.Provider value={context}>
      <div
        ref={room}
        data-slot="chat-room"
        data-room=""
        data-chat={chat}
        className="relative flex min-h-0 flex-1 flex-col"
        style={fadeColor ? ({ "--composer-fade-color": fadeColor } as CSSProperties) : undefined}
      >
        {children}
        <div data-slot="chat-over" className="pointer-events-none absolute inset-0">
          <div
            ref={compose}
            data-slot="chat-compose"
            className="pointer-events-none absolute inset-x-0 bottom-[calc(-1*var(--composer-lowered,0px))] isolate px-4 pb-(--composer-foot) *:pointer-events-auto"
          >
            {composer}
          </div>
        </div>
      </div>
    </ChatRoomContext.Provider>
  )
}
