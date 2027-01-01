import {
  Action,
  Actions,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  useIsMobile,
} from "@veynode/ui"
import { EllipsisIcon } from "lucide-react"
import { cloneElement, type ReactElement, type ReactNode, useState } from "react"

export type MoreWay = {
  name: string
  /** What that means, in a sentence. */
  detail?: string | undefined
  disabled?: boolean | undefined
  onChoose: () => void
}

type MoreWaysProps = {
  /** What the card is about. */
  title: string
  /** What there is to read of it. */
  why?: ReactNode
  ways: MoreWay[]
  /** A `Button`. Without words it gets its sign and its name here. */
  button: ReactElement<{ "aria-label"?: string; children?: ReactNode; onClick?: () => void }>
  /** What leads to `why` in the menu, and the name of the button when there is nothing else. */
  name?: string
}

/**
 * What a card of the talk has no room for: why it asks, and what else can be done with it. So the card stays as high in
 * each of its states. In a menu, and on a phone in a sheet, which has the words too.
 */
export function MoreWays({ title, why, ways, button, name = "Why" }: MoreWaysProps) {
  const phone = useIsMobile()
  const [open, setOpen] = useState(false)
  if (!why && ways.length === 0) return null
  const inMenu = !phone && ways.length > 0
  const sign = <EllipsisIcon />
  return (
    <>
      {inMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={cloneElement(button, { "aria-label": "More" })}>{sign}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={ways.some(({ detail }) => detail) ? "w-72" : "w-52"}>
            {/* Once the menu has given the focus back. */}
            {why && <DropdownMenuItem onClick={() => setTimeout(() => setOpen(true))}>{name}</DropdownMenuItem>}
            {ways.map(({ name, detail, disabled, onChoose }) => (
              <DropdownMenuItem key={name} disabled={disabled} onClick={onChoose}>
                {detail ? (
                  <span className="flex flex-col">
                    {name}
                    <span className="text-xs text-muted-foreground">{detail}</span>
                  </span>
                ) : (
                  name
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        cloneElement(button, {
          ...(!button.props.children && { "aria-label": ways.length > 0 ? "More" : name, children: sign }),
          onClick: () => setOpen(true),
        })
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pr-10">{title}</DialogTitle>
          </DialogHeader>
          {why && <div className="flex flex-col gap-2 text-sm wrap-anywhere text-muted-foreground">{why}</div>}
          {phone && ways.length > 0 && (
            <Actions isRead>
              {ways.map(({ name, detail, disabled, onChoose }) => (
                <Action
                  key={name}
                  name={name}
                  detail={detail}
                  disabled={disabled ?? false}
                  onClick={() => {
                    setOpen(false)
                    onChoose()
                  }}
                />
              ))}
            </Actions>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
