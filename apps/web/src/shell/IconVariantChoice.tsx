import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sticker,
  type StickerColor,
  type StickerKind,
} from "@veynode/ui"
import { useState } from "react"

export type IconVariant = { kind: StickerKind; name: string; short: string }

/**
 * An icon slot that folds related hardware variants (e.g. Apple Mac models) into a floating tray opened on hover or tap.
 * When one of the variants is active, its sticker is shown directly in the slot.
 */
export function IconVariantChoice(props: {
  base: StickerKind
  name: string
  group: readonly IconVariant[]
  activeKind: StickerKind | undefined
  color: StickerColor | undefined
  onPick: (kind: StickerKind) => void
}) {
  const [open, setOpen] = useState(false)
  const active = props.group.find((one) => one.kind === props.activeKind)
  const shown = active?.kind ?? props.base
  const label = active?.name ?? props.name
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={140}
        closeDelay={180}
        render={
          <Button
            variant="ghost"
            aria-label={`${label} variants`}
            aria-pressed={active !== undefined}
            title={`${label} — hover or click for models`}
            className="relative px-0 [--control:48px] aria-pressed:bg-foreground/12"
          />
        }
      >
        <Sticker kind={shown} color={props.color} size={32} />
        <span
          aria-hidden
          className="pointer-events-none absolute right-1.5 bottom-1.5 size-0 border-t-[5px] border-r-[5px] border-t-transparent border-r-current opacity-35"
        />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" sideOffset={6} className="w-auto rounded-2xl p-1.5">
        <div role="group" aria-label={`${props.name} models`} className="flex items-center gap-1">
          {props.group.map((item) => (
            <Button
              key={item.kind}
              variant="ghost"
              aria-label={item.name}
              aria-pressed={props.activeKind === item.kind}
              title={item.name}
              onClick={() => {
                props.onPick(item.kind)
                setOpen(false)
              }}
              className="h-auto! min-w-13 flex-col gap-1 rounded-xl! px-2 py-2 [--control:auto] aria-pressed:bg-foreground/12"
            >
              <Sticker kind={item.kind} color={props.color} size={32} />
              <span className="text-[11px] leading-none font-medium text-muted-foreground">{item.short}</span>
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
