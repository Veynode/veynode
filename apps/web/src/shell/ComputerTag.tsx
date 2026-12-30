import type { CSSProperties } from "react"

import { isPlaceHeld, type Place } from "../data/nodes"
import { ComputerIcon, computerPaint } from "./ComputerIcon"
import "./computer-tag.css"

/** Display name for a computer badge: always uses its own name, falling back only before it has been told. */
const computerLabel = ({ name, isHere }: Pick<Place, "name" | "isHere">): string =>
  name || (isHere ? "This computer" : "Computer")

type ComputerTagProps = {
  place: Place
  size?: "sm" | "xs"
  onClick?: (() => void) | undefined
  title?: string | undefined
  className?: string | undefined
}

/**
 * Tinted capsule showing a computer's auto-detected sticker icon and name. Turns neutral gray and dimmed when the
 * computer is offline so unreachable tasks stand out from active ones.
 */
export function ComputerTag({ place, size = "sm", onClick, title, className }: ComputerTagProps) {
  const label = computerLabel(place)
  const offline = !isPlaceHeld(place)
  const iconSize = size === "xs" ? 13 : 14
  const style = offline ? undefined : ({ "--computer-tint": computerPaint(place) } as CSSProperties)
  const tooltip = title ?? (offline ? `${label} (Offline)` : label)
  const content = (
    <>
      <span data-part="icon">
        <ComputerIcon place={place} size={iconSize} />
      </span>
      <span data-part="name">{label}</span>
    </>
  )
  if (onClick) {
    return (
      <button
        type="button"
        data-slot="computer-tag"
        data-size={size}
        data-offline={offline ? "" : undefined}
        style={style}
        title={tooltip}
        aria-label={offline ? `${label} (Offline), open details` : `${label}, open details`}
        className={className}
        onClick={onClick}
      >
        {content}
      </button>
    )
  }
  return (
    <span
      data-slot="computer-tag"
      data-size={size}
      data-offline={offline ? "" : undefined}
      style={style}
      title={tooltip}
      className={className}
    >
      {content}
    </span>
  )
}

/** Compact computer line shown under a session title on mobile (bar and floating glass capsule). */
export function ComputerSubline({ place, compact = false }: { place: Place; compact?: boolean }) {
  const label = computerLabel(place)
  const offline = !isPlaceHeld(place)
  return (
    <span data-slot="computer-subline" data-compact={compact ? "" : undefined} data-offline={offline ? "" : undefined}>
      <span data-part="icon">
        <ComputerIcon place={place} size={compact ? 12 : 13} />
      </span>
      <span data-part="name">{label}</span>
    </span>
  )
}
