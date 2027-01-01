import { memo } from "react"

import { nameOf, shortened } from "./where"

/** So many letters at the end are always seen. */
const END = 10
/** Shorter ones have room everywhere, or are cut at their end. */
const LEAST = 18

/** In one line. As in the Finder a long name loses its middle: how it ends says what it is. */
export function Name({ name }: { name: string }) {
  const letters = [...nameOf(name)]
  if (letters.length < LEAST) return letters.join("")
  // A space there would look like a gap after the three dots.
  let cut = letters.length - END
  while (letters[cut] === " ") cut++
  return (
    <>
      <span data-part="begins">{letters.slice(0, cut).join("")}</span>
      <span data-part="ends">{letters.slice(cut).join("")}</span>
    </>
  )
}

let pen: CanvasRenderingContext2D | null | undefined
/** As in disk.css. */
function widthOf(text: string): number {
  if (pen === undefined) {
    pen = document.createElement("canvas").getContext("2d")
    if (pen) pen.font = `12px ${getComputedStyle(document.body).fontFamily}`
  }
  return pen?.measureText(text).width ?? 0
}

/** Under an icon, in two lines at most. `room`: how wide they may be, in px. */
export const NameInTwo = memo(({ name, room }: { name: string; room: number }) => (
  <span>{shortened(name, (text) => widthOf(text) <= room).join("\n")}</span>
))
