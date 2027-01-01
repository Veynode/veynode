import type { ReactNode, Ref } from "react"
import { Link, useMode, useOfStack } from "@veynode/navigation/react"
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
  /**
   * `icon`: its icon alone, beside others like it; the label is said on hover. `wide`: a row that takes the room
   * that the icons beside it leave.
   */
  look?: "icon" | "wide" | undefined
} & (
  | {
      page: PageName
      to: string
      /** The dialog that a wide screen opens instead, over the page that is there. */
      overlay?: string
      /** Besides going there, also when that page is the one that is there. */
      onPress?: () => void
    }
  /** It has no page: a dialog everywhere. */
  | { page?: never; to?: never; onPress?: never; overlay: string }
)

const LOOKS = {
  // Beats the padding that a button with an icon first has. The last one of these is over the chevrons of the folders.
  icon: "w-9 justify-center px-0!",
  wide: "",
}

/** A list's row that leads to a page or a dialog, marked while that page is open beside the list. */
export function NavRow({ page, to, icon, label, overlay, onPress, count = 0, mark, ref, look }: NavRowProps) {
  const navigator = useAppNavigator()
  const wide = useMode() !== "stack"
  const open = useOfStack(({ stack, notFound }) => {
    // A session and Tabs have rows of their own, also over another page.
    const isHere = stack.some(isGlobal) ? page === "/tabs" : stack.some((entry) => entry.name === page)
    return !notFound && isHere && !stack.some(isSession)
  })
  return (
    <SidebarMenuItem ref={ref} className={look === "wide" ? "min-w-0 flex-1" : undefined}>
      <SidebarMenuButton
        isActive={wide && open}
        className={look && LOOKS[look]}
        title={look === "icon" ? label : undefined}
        aria-label={look === "icon" ? label : undefined}
        render={
          overlay && (wide || to === undefined) ? (
            <button type="button" onClick={() => navigator.openOverlay(overlay)} />
          ) : (
            <Link to={to!} onClick={onPress} />
          )
        }
      >
        {icon}
        {look !== "icon" && <span data-part="label">{label}</span>}
        {mark && <Dot look={mark} className={look === "icon" ? "absolute top-1 left-1/2 ml-2" : "ml-auto mr-1"} />}
        {count > 0 && (
          <span className="ml-auto pr-1 text-xs text-muted-foreground tabular-nums max-md:text-sm">{count}</span>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
