import { typesOnScreen } from "@veynode/keyboard"
import { AnimatePresence, Button, duration, ease, motion, transitions } from "@veynode/ui"
import { ArrowDownIcon, MessageCircleQuestionMarkIcon } from "lucide-react"
import { type MouseEventHandler, useRef, useState } from "react"

import { useWidthGlide } from "./use-glide"

type ScrollToEndProps = {
  /** The reader is further up. */
  shown: boolean
  /** How many messages came since. */
  news: number
  /** What was being written when the reader left the end is complete now. */
  completed: boolean
  /** Something there waits for their answer. */
  asks: boolean
  onClick: MouseEventHandler<HTMLElement>
}

const ASKS = "Needs your answer"

/** The button over the end of a talk that goes back there: an arrow, and what the reader misses, if anything. */
export function ScrollToEnd({ shown, news, completed, asks, onClick }: ScrollToEndProps) {
  const button = useRef<HTMLButtonElement>(null)
  const count = news > 0 ? `${news > 99 ? "99+" : news} new ${news === 1 ? "message" : "messages"}` : undefined
  const words = asks ? ASKS : (count ?? (completed ? "Reply complete" : undefined))
  // At the end nothing is missed any more, but it keeps its words until it is gone.
  const [said, setSaid] = useState(shown ? words : undefined)
  if (shown && said !== words) setSaid(words)
  if (!shown && !asks && said === ASKS) setSaid(undefined)
  useWidthGlide(button, said)
  const Icon = said === ASKS ? MessageCircleQuestionMarkIcon : ArrowDownIcon
  return (
    <Button
      ref={button}
      // Its own, or the rules for buttons would shape and move it.
      data-slot="scroll-to-end"
      data-scroll-to-end=""
      data-news={said && (said === ASKS ? "asks" : "count")}
      aria-label={said === undefined ? "Scroll to end" : undefined}
      variant="ghost"
      size="icon-lg"
      inert={!shown}
      // Whoever is writing on the screen goes on: without the focus the keyboard would go.
      onMouseDown={(event) => typesOnScreen() && event.preventDefault()}
      onClick={onClick}
      onTransitionEnd={({ propertyName }) => !shown && propertyName === "opacity" && setSaid(undefined)}
    >
      <Icon className="size-5 max-md:size-5.5" strokeWidth={2.4} />
      <span data-slot="scroll-to-end-words">
        <AnimatePresence initial={false} mode="popLayout">
          {said !== undefined && (
            // Another number is not another thing to say: it changes in its place.
            <motion.span
              key={said === ASKS ? "asks" : "news"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              // Quick at first: the next ones come over its letters.
              exit={{ opacity: 0, transition: { duration: duration.popOut, ease: ease.out } }}
              transition={transitions.settle}
            >
              {said}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </Button>
  )
}
