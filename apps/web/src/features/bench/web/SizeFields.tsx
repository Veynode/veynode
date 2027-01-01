import { Button, Input } from "@veynode/ui"
import { RotateCwSquareIcon } from "lucide-react"
import { useState } from "react"

import { type Size, within } from "./sizes"

/** The size in numbers, which can be written too. */
export function SizeFields({ size, onSize }: { size: Size; onSize: (size: Size) => void }) {
  return (
    <>
      <Px label="Width" value={size.width} onChange={(width) => onSize({ ...size, width })} />
      ×
      <Px label="Height" value={size.height} onChange={(height) => onSize({ ...size, height })} />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Rotate"
        title="Rotate"
        onClick={() => onSize({ ...size, width: size.height, height: size.width })}
      >
        <RotateCwSquareIcon />
      </Button>
    </>
  )
}

function Px({ label, value, onChange }: { label: string; value: number; onChange: (px: number) => void }) {
  const [written, setWritten] = useState<string>()
  const settle = () => {
    const px = Number(written)
    if (written !== undefined && px > 0) onChange(within(px))
    setWritten(undefined)
  }
  return (
    <Input
      aria-label={label}
      inputMode="numeric"
      enterKeyHint="done"
      data-quiet=""
      className="w-14 px-1 text-center text-foreground tabular-nums [--control:24px] md:text-xs max-md:[--control:32px]"
      value={written ?? value}
      onChange={(e) => setWritten(e.target.value.replace(/\D/g, ""))}
      onBlur={settle}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
        if (e.key === "Escape") setWritten(undefined)
        const step = { ArrowUp: 1, ArrowDown: -1 }[e.key]
        if (!step) return
        e.preventDefault()
        onChange(within(value + step * (e.shiftKey ? 10 : 1)))
      }}
    />
  )
}
