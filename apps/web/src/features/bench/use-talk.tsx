import { usePage } from "@veynode/navigation/react"
import { createContext, useContext, useRef } from "react"

/** Ends the full view of the tabs, while there is one. */
export const LeaveFull = createContext<(() => void) | undefined>(undefined)

/** The way from a tab to the conversation, where the words are that the tab has put into the composer. */
export function useTalk() {
  const { goBack } = usePage()
  const leaveFull = useContext(LeaveFull)
  const mark = useRef<HTMLSpanElement>(null)
  return {
    /**
     * Goes into the tab. It is there only where the bench hides the conversation. The width is that of the sheet with
     * both in it: a terminal and others in between are containers too.
     */
    mark: <span ref={mark} className="absolute @min-[720px]/sheet:hidden" />,
    show: () => {
      leaveFull?.()
      if (mark.current && getComputedStyle(mark.current).display !== "none") goBack()
    },
  }
}
