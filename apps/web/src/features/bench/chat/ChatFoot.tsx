import { BackgroundShelf } from "@veynode/chat"
import type { ComponentProps, ReactNode, Ref } from "react"

type ChatFootProps = {
  ref?: Ref<HTMLDivElement>
  /** What there is to say over all of it. */
  notices?: ReactNode
  shelf: ComponentProps<typeof BackgroundShelf>
  /** The composer. */
  children: ReactNode
}

/** What floats over the end of a talk. Where nothing of it is, such as the room of the shelf, the talk can be touched. */
export function ChatFoot({ ref, notices, shelf, children }: ChatFootProps) {
  return (
    <div ref={ref} className="pointer-events-none! *:pointer-events-auto">
      {notices}
      <BackgroundShelf {...shelf} />
      {children}
    </div>
  )
}
