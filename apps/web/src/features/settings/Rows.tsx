import {
  Action,
  Actions,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSwitchItem,
  DropdownMenuTrigger,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  SwitchAction,
  useIsMobileOnceClosed,
} from "@veynode/ui"
import { EllipsisIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import { Problem } from "../../shell/Problem"

/** Things of one kind in one card. The page's title says what they are. */
export { Actions as Rows } from "@veynode/ui"

type SectionProps = {
  icon?: ReactNode
  name: string
  /** What it is, in a word. */
  note?: ReactNode
  /** One button at the end of that line. */
  action?: ReactNode
  children: ReactNode
}

/** One of several cards, under its name. */
export const Section = ({ icon, name, note, action, children }: SectionProps) => (
  <section aria-label={name} className="flex flex-col gap-1.5">
    <div className="flex h-8 items-center gap-2.5 px-3 max-md:h-10">
      {icon}
      <h3 className="min-w-0 truncate text-sm font-medium max-md:text-base">{name}</h3>
      {note && <span className="flex-none text-xs text-muted-foreground max-md:text-sm">{note}</span>}
      {/* Above the rows' "…". */}
      {action && <div className="-mr-[5px] ml-auto flex flex-none max-md:-mr-[9px]">{action}</div>}
    </div>
    {children}
  </section>
)

export type RowProps = {
  icon?: ReactNode
  name: ReactNode
  /** Under the name: how it is now. */
  detail?: ReactNode
  /** Only what is wrong with it, in two or three words. What works says nothing. */
  problem?: string | false | undefined
  /** What to do about that, or why: shown when the problem is pressed. */
  reason?: ReactNode
  /** What it is, in a word. */
  value?: ReactNode
  /** At the end: its menu. */
  children?: ReactNode
}

/** One thing. */
export function Row({ icon, name, detail, value, problem, reason, children }: RowProps) {
  return (
    <div role="listitem" className="relative">
      <Item size="sm">
        {icon && <ItemMedia variant="icon">{icon}</ItemMedia>}
        <ItemContent className="min-w-0">
          <ItemTitle>{name}</ItemTitle>
          {detail && <ItemDescription>{detail}</ItemDescription>}
        </ItemContent>
        <ItemActions className="flex-none">
          {value && <span className="text-muted-foreground">{value}</span>}
          {problem && <Problem reason={reason}>{problem}</Problem>}
          {children}
        </ItemActions>
      </Item>
    </div>
  )
}

export type RowAction = { name: string } & (
  | { icon: ReactNode; destructive?: boolean; disabled?: boolean; onClick: () => void }
  | { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }
)

type RowActionsProps = {
  of: string
  /** The menu has room for a long name. */
  wide?: boolean
  /** In their order; what takes something away comes last. */
  actions: (RowAction | false | undefined)[]
}

/**
 * What can be done with a row's thing: a menu at its "…", on a phone a dialog with rows for a finger. Its glyph ends
 * where the words of the other rows do.
 */
export function RowActions({ of, wide = false, actions }: RowActionsProps) {
  const [open, setOpen] = useState(false)
  const phone = useIsMobileOnceClosed(open)
  const shown = actions.filter((one) => !!one)
  const button = <Button variant="ghost" size="icon" className="-mr-2 max-md:-mr-3" aria-label={`More about ${of}`} />
  if (phone) {
    const row = (one: RowAction) =>
      "onChange" in one ? (
        <SwitchAction key={one.name} {...one} />
      ) : (
        <Action
          key={one.name}
          icon={one.icon}
          name={one.name}
          disabled={one.disabled ?? false}
          onClick={() => {
            // It goes first: what is done may open another one.
            setOpen(false)
            one.onClick()
          }}
        />
      )
    const takesAway = (one: RowAction) => "destructive" in one && !!one.destructive
    const rest = shown.filter((one) => !takesAway(one))
    const last = shown.filter(takesAway)
    return (
      <Dialog open={open} onOpenChange={(to) => setOpen(to)}>
        <DialogTrigger render={button}>
          <EllipsisIcon />
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="truncate">{of}</DialogTitle>
          </DialogHeader>
          <div className="flex min-w-0 flex-col gap-3">
            {rest.length > 0 && <Actions>{rest.map(row)}</Actions>}
            {last.length > 0 && <Actions destructive>{last.map(row)}</Actions>}
          </div>
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <DropdownMenu open={open} onOpenChange={(to) => setOpen(to)}>
      <DropdownMenuTrigger render={button}>
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={wide ? "w-64" : "w-48"}>
        {shown.map((one) =>
          "onChange" in one ? (
            <DropdownMenuSwitchItem
              key={one.name}
              disabled={one.disabled ?? false}
              checked={one.checked}
              onCheckedChange={one.onChange}
            >
              <span className="flex-1">{one.name}</span>
            </DropdownMenuSwitchItem>
          ) : (
            <DropdownMenuItem
              key={one.name}
              variant={one.destructive ? "destructive" : "default"}
              disabled={one.disabled ?? false}
              onClick={one.onClick}
            >
              {one.name}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
