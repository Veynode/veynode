import { useId } from "react"
import { cn } from "cn"

import {
  defaultColor,
  drawings,
  paints,
  ROW_STICKER,
  STICKER_MIN_SIZE,
  type Drawing,
  type StickerColor,
  type StickerKind,
} from "./art"

export type StickerProps = {
  kind: StickerKind
  color?: StickerColor | undefined
  /** `row`: as every row of a list has it. */
  size?: number | "row" | undefined
  /** Draw without the outline, shadow and tilt. By itself below STICKER_MIN_SIZE. */
  flat?: boolean | undefined
  className?: string | undefined
}

/** An object icon as a sticker: the kind's drawing, a white outline, a soft shadow, a tilt. */
export function Sticker({ kind, color = defaultColor[kind], ...look }: StickerProps) {
  const { tilt, sil, art } = drawings[kind] as Drawing
  return <StickerSvg tilt={tilt} sil={sil} art={art(paints[color])} {...look} />
}

type StickerSvgProps = Pick<StickerProps, "size" | "flat" | "className"> & { tilt: number; sil: string; art: string }

/** The white around it is half as wide. */
const OUTLINE = 7.5
/**
 * The soft shadow, from the outside in: how far each layer goes beyond the white, and how dark it is. Not a filter: from
 * the one of an SVG on, Chrome on some Androids drew nothing more of a row, not even its name.
 */
const SHADOW = [
  [3.2, 0.008],
  [2.2, 0.016],
  [1.3, 0.03],
  [0.5, 0.045],
  [-0.3, 0.055],
  [-1.1, 0.06],
] as const

/** `art`: the drawing itself, as SVG. `sil`: its outline, along which the sticker is cut. */
export function StickerSvg({ tilt, sil, art, size: wanted = 32, flat, className }: StickerSvgProps) {
  const size = wanted === "row" ? ROW_STICKER : wanted
  const isFlat = flat ?? size < STICKER_MIN_SIZE
  const id = useId().replace(/:/g, "")
  const svg = isFlat
    ? `<g transform="translate(32 32) scale(1.14) translate(-32 -32)">${art}</g>`
    : `<defs><clipPath id="${id}c"><path d="${sil}"/></clipPath></defs>` +
      `<g transform="rotate(${tilt} 32 32) translate(4.5 4.5) scale(.86)">` +
      `<g transform="translate(0 1.6)" fill="none" stroke="#0b0d12" stroke-linejoin="round">${SHADOW.map(
        ([out, dark]) => `<path d="${sil}" stroke-width="${OUTLINE + 2 * out}" stroke-opacity="${dark}"/>`,
      ).join("")}</g>` +
      `<path d="${sil}" fill="#fff" stroke="#fff" stroke-width="${OUTLINE}" stroke-linejoin="round"/>` +
      `<g clip-path="url(#${id}c)">${art}<path d="M-6 34L42 -4h9L-6 44Z" fill="#fff" opacity=".16"/></g></g>`
  return (
    <svg
      aria-hidden
      data-sticker=""
      focusable="false"
      viewBox="0 0 64 64"
      overflow="visible"
      width={size}
      height={size}
      // Rows size every nested svg (size-4, size-full); the sticker keeps the size it was given.
      className={cn("shrink-0", className)}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
