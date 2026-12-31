import type { ReactNode, Ref } from "react"
import { Link, useMode, useStackState } from "@veynode/navigation/react"
import { SidebarMenuButton, SidebarMenuItem } from "@veynode/ui"

import { Dot } from "./Dot"
import { isGlobal, isSession, type PageName, useAppNavigator } from "../navigation"

type NavRowProps = {
  icon: ReactNode
  label: string
  /** How many things are there. None is not said. */
  count?: number
  /** A dot: something waits for the person there, went wrong, or is new. */
  mark?: "asks" | "failed" | "new" | undefined
  ref?: Ref<HTMLLIElement>
  /** Its icon alone, beside others like it. The label is said on hover. */
  compact?: boolean
} & (
  | {
      page: PageName
      to: string
      /** The dialog that a wide screen opens instead, over the page that is there. */
      overlay?: string
    }
  /** It has no page: a dialog everywhere. */
  | { page?: never; to?: never; overlay: string }
)

/** A list's row that leads to a page or a dialog, marked while that page is open beside the list. */
export function NavRow({ page, to, icon, label, overlay, count = 0, mark, ref, compact }: NavRowProps) {
  const navigator = useAppNavigator()
  const wide = useMode() !== "stack"
  const { stack, notFound } = useStackState()
  // A session and Tabs have rows of their own, also over another page.
  const isHere = stack.some(isGlobal) ? page === "/tabs" : stack.some((entry) => entry.name === page)
  const open = !notFound && isHere && !stack.some(isSession)
  return (
    <SidebarMenuItem ref={ref}>
      <SidebarMenuButton
        isActive={wide && open}
        // Beats the padding that a button with an icon first has. The last one's icon sits 4px to the right, over the
        // chevrons of the folders, and its shade still ends where a row's does.
        className={compact ? "w-11 justify-center px-0! group-last/menu-item:pl-2!" : undefined}
        title={compact ? label : undefined}
        aria-label={compact ? label : undefined}
        render={
          overlay && (wide || to === undefined) ? (
            <button type="button" onClick={() => navigator.openOverlay(overlay)} />
          ) : (
            <Link to={to!} />
          )
        }
      >
        {icon}
        {!compact && <span data-part="label">{label}</span>}
        {mark && <Dot look={mark} className={compact ? "absolute top-1 left-1/2 ml-2" : "ml-auto mr-1"} />}
        {count > 0 && (
          <span className="ml-auto pr-1 text-xs text-muted-foreground tabular-nums max-md:text-sm">{count}</span>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
