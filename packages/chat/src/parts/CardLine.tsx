import type { ReactNode } from "react"

/**
 * The last line of a card in the talk: at the left how it stands (a sign and a few words, or how far it is), at the right
 * what can be done. It is as high with either of them missing, so that a card keeps its height from state to state.
 */
export const CardLine = ({ children, ways }: { children?: ReactNode; ways?: ReactNode }) => (
  <div data-slot="card-line" data-fold-row="">
    <div data-slot="card-state">{children}</div>
    {ways && <div data-slot="card-ways">{ways}</div>}
  </div>
)
