import type { ReactNode } from "react"

import { CardBar, type CardBarProps } from "./CardBar"

/** What it is drawn in: as wide as the card, as a screen is, and no higher than this (styles.css). */
const SHAPE = 16 / 10
const MOST = 480

/** How high the picture in a card of this width is, with the line over it. */
export const pictureRoom = (width: number) => Math.min(MOST, (width - 2) / SHAPE)

/**
 * A page or a screen that the agent uses, in the conversation itself: only to be looked at, so a finger that scrolls does
 * nothing there. A press leads to where the person can use it. Without `children` it is only the line that says which
 * one it is.
 */
export const WatchedCard = ({ children, ...bar }: CardBarProps & { children?: ReactNode }) => (
  <div data-slot="app-inline" data-shown data-watched>
    <CardBar {...bar} />
    {children !== undefined && (
      <button type="button" data-slot="watched-room" aria-label={`Open ${bar.title}`} onClick={bar.onOpen}>
        {children}
      </button>
    )}
  </div>
)
