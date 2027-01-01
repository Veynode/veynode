import { ChevronDownIcon } from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@veynode/ui"
import type { ReactNode } from "react"

import { CardLine } from "./CardLine"

type AskHeadProps = {
  /** A box as wide as the card, between its words and its last line. */
  children?: ReactNode
  icon: ReactNode
  title: string
  /** What there is to know beside the title, in one line. */
  line?: string | undefined
  /**
   * How the two lines over that of the state are shared. `title`: a long title takes both, and `line` is seen where it
   * leaves room. `line`: each has one.
   */
  first: "title" | "line"
  /** How it stands, in one line. */
  state: ReactNode
  /** What can be done, beside that. The line is as high without. */
  ways?: ReactNode
  /** What there is to unfold, to be read before an answer. */
  more?: { open: boolean; onOpenChange: (open: boolean) => void; content: ReactNode } | undefined
}

/**
 * What a card that asks the person for something has in it: what, and in one line how that stands and what to do. It
 * is as high for every title: what is cut can be read in full once `more` is unfolded, or in `MoreWays`.
 */
export function AskHead({ children, icon, title, line, first, state, ways, more }: AskHeadProps) {
  const words = <span data-slot="ask-title">{title}</span>
  return (
    <>
      <Collapsible data-slot="ask-head" open={more?.open ?? false} onOpenChange={more?.onOpenChange}>
        {icon}
        <div className="min-w-0 flex-1">
          <div data-slot="ask-words" data-first={more?.open ? "all" : first}>
            <h4 data-fold-row="" className="text-sm font-semibold wrap-anywhere">
              {more ? (
                <CollapsibleTrigger className="flex w-full items-start gap-1 text-left">
                  {words}
                  <ChevronDownIcon data-chevron className="h-lh w-4 flex-none text-muted-foreground" />
                </CollapsibleTrigger>
              ) : (
                words
              )}
            </h4>
            {line && <p className="text-sm wrap-anywhere text-muted-foreground">{line}</p>}
          </div>
          {more && (
            <CollapsibleContent>
              <div className="py-1.5 text-sm text-muted-foreground">{more.content}</div>
            </CollapsibleContent>
          )}
        </div>
      </Collapsible>
      {children}
      <CardLine ways={ways}>{state}</CardLine>
    </>
  )
}
