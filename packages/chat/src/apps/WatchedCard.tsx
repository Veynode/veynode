import { CardBar, type CardBarProps } from "./CardBar"

/** That the agent used a page or a screen, in the conversation itself: one line, with the way to it. */
export const WatchedCard = (bar: CardBarProps) => (
  <div data-slot="app-inline" data-shown data-watched>
    <CardBar {...bar} />
  </div>
)
