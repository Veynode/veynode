import { typesOnScreen } from "@veynode/keyboard"
import { AnimatePresence, Button, duration, ease, motion, transitions } from "@veynode/ui"
import { ArrowDownIcon, CheckIcon, MessageCircleQuestionMarkIcon } from "lucide-react"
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
const DONE = "Reply complete"

/** One takes the place of the other: both are in one cell, so nothing beside them moves. */
const swap = {
  initial: { opacity: 0, scale: 0.6 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.6, transition: transitions.leave },
  transition: transitions.settle,
}
const badge = {
  initial: { opacity: 0, scale: 0.4 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.4, transition: transitions.leave },
  transition: { type: "tween", duration: duration.glide, ease: ease.spring, opacity: { duration: duration.popOut } },
} as const
/** The new number comes from below, as the message did, and the old one goes up. */
const roll = {
  initial: { opacity: 0, y: 9 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -9 },
  transition: transitions.settle,
}

/**
 * The button over the end of a talk that goes back there. It is a round arrow that stays as it is when something came:
 * how much is in a badge at its edge. Only what waits for the reader's answer opens it, for its words.
 */
export function ScrollToEnd({ shown, news, completed, asks, onClick }: ScrollToEndProps) {
  const button = useRef<HTMLButtonElement>(null)
  const missed = asks ? ASKS : news > 0 ? (news > 99 ? "99+" : `${news}`) : completed ? DONE : undefined
  // At the end nothing is missed any more, but it keeps what it says until it is gone.
  const [said, setSaid] = useState(shown ? missed : undefined)
  if (shown && said !== missed) setSaid(missed)
  if (!shown && !asks && said === ASKS) setSaid(undefined)
  const isAsking = said === ASKS
  useWidthGlide(button, isAsking ? ASKS : undefined)
  const isCount = said !== undefined && !isAsking && said !== DONE
  const label = isCount ? `${said} new ${said === "1" ? "message" : "messages"}` : said
  const Icon = isAsking ? MessageCircleQuestionMarkIcon : ArrowDownIcon
  return (
    <Button
      ref={button}
      // Its own, or the rules for buttons would shape and move it.
      data-slot="scroll-to-end"
      data-scroll-to-end=""
      data-asks={isAsking || undefined}
      aria-label={isAsking ? undefined : label ? `${label}, scroll to end` : "Scroll to end"}
      variant="ghost"
      size="icon-lg"
      inert={!shown}
      // Whoever is writing on the screen goes on: without the focus the keyboard would go.
      onMouseDown={(event) => typesOnScreen() && event.preventDefault()}
      onClick={onClick}
      onTransitionEnd={({ propertyName }) => !shown && propertyName === "opacity" && setSaid(undefined)}
    >
      <span data-slot="scroll-to-end-icon">
        <AnimatePresence initial={false}>
          <motion.span key={isAsking ? "asks" : "arrow"} {...swap}>
            <Icon className="size-5 max-md:size-5.5" strokeWidth={2.2} />
          </motion.span>
        </AnimatePresence>
      </span>
      <span data-slot="scroll-to-end-words">
        <AnimatePresence initial={false} mode="popLayout">
          {isAsking && (
            <motion.span
              key="asks"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: duration.popOut, ease: ease.out } }}
              transition={transitions.settle}
            >
              {ASKS}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <AnimatePresence initial={false}>
        {said !== undefined && !isAsking && (
          <motion.span key="badge" data-slot="scroll-to-end-badge" {...badge}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={said} {...roll}>
                {said === DONE ? <CheckIcon className="size-3" strokeWidth={3.5} /> : said}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  )
}
