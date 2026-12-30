import { colorChoices, type StickerColor } from "@veynode/ui"

/** Those that are told apart best. The quieter ones look much like some of them, and come when these are used up. */
const FIRST = colorChoices.slice(0, 8)
const THEN = colorChoices.slice(8)

/** FNV-1a, its bits mixed once more: the last ones pick the color. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * A color for each computer by its id, so that it is the same on every device. One that is taken goes on to the next
 * free one, as long as there are any. `chosen`: the person gave it that one, which one of the same id without a choice
 * does not take from it.
 */
export function colorsOf(computers: { id: string; chosen?: StickerColor | undefined }[]): Map<string, StickerColor> {
  const colors = new Map<string, StickerColor>()
  for (const { id, chosen } of computers) if (chosen) colors.set(id, chosen)
  const taken = new Set(colors.values())
  const ids = computers.flatMap(({ id }) => (colors.has(id) ? [] : [id]))
  // In the same order everywhere: each device has the one the person sits at first.
  for (const id of ids.toSorted((a, b) => (a < b ? -1 : 1))) {
    const at = hash(id)
    const free = (some: StickerColor[]) =>
      some.map((_, i) => some[(at + i) % some.length]!).find((color) => !taken.has(color))
    const color = free(FIRST) ?? free(THEN) ?? colorChoices[at % colorChoices.length]!
    colors.set(id, color)
    taken.add(color)
  }
  return colors
}
