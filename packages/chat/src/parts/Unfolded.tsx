import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  Popover,
  PopoverContent,
  useIsMobile,
} from "@veynode/ui"
import type { MouseEvent, ReactNode, RefObject } from "react"

/** For the button of it: whoever is writing goes on. */
export const keepWriting = (event: MouseEvent) => event.preventDefault()

/**
 * What a line on the composer opens: a dialog on a phone, and elsewhere above its button. `isList`: its rows have room of
 * their own around them, and there may be many.
 */
export function Unfolded({
  button,
  open,
  setOpen,
  title,
  isList = false,
  children,
}: {
  button: RefObject<HTMLButtonElement | null>
  open: boolean
  setOpen: (open: boolean) => void
  title: string
  isList?: boolean
  children: ReactNode
}) {
  const phone = useIsMobile()
  if (phone)
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-3">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {isList ? <DialogScroll className="px-0">{children}</DialogScroll> : children}
        </DialogContent>
      </Dialog>
    )
  return (
    <Popover
      open={open}
      onOpenChange={(to, { event }) => {
        // The button closes it by itself.
        if (to || !button.current?.contains(event.target as Node | null)) setOpen(to)
      }}
    >
      <PopoverContent
        anchor={button}
        side="top"
        align="start"
        aria-label={title}
        className={`max-w-(--available-width) overflow-y-auto ${
          isList
            ? "max-h-[min(28rem,var(--available-height))] w-[380px] p-1.5"
            : "max-h-[min(20rem,var(--available-height))] w-[360px]"
        }`}
      >
        <h2 className={`pb-1 text-xs font-medium text-muted-foreground ${isList ? "px-2.5 pt-1.5" : ""}`}>{title}</h2>
        {children}
      </PopoverContent>
    </Popover>
  )
}
