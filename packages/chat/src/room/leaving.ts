/**
 * What was in the composer beside the words when they were sent: where each was, what it was called, and its picture if
 * it was only that.
 */
export type Leaving = {
  at: number
  parts: LeavingPart[]
  /** The lines about what Apps tell with it. They go a little later, once the node has taken them, and say so then. */
  notes: LeavingNote[]
}

/** `film`: where the picture of a video was in its card. */
type LeavingPart = {
  box: DOMRect
  name: string | undefined
  picture: HTMLCanvasElement | undefined
  film: DOMRect | undefined
}

/** `line`: a copy of it. */
export type LeavingNote = { box: DOMRect; name: string; line: HTMLElement }

/** As wide as a picture gets in the talk on a phone, in its pixels. */
const WIDEST = 720

/** Large pictures take some 25 ms each to decode. With many of them the button would hang. */
const DECODES_MS = 16

/** To be asked while they are still there. */
export function leavingFrom(composer: Element): Leaving {
  const at = performance.now()
  const parts = [...composer.querySelectorAll("[data-attached]")].map((part) => {
    const picture = part.querySelector<HTMLImageElement>(":scope > [data-picture] > img")
    const hasTime = performance.now() - at < DECODES_MS
    const copy = picture ? copyOf(picture, hasTime) : undefined
    const film = part.querySelector('[data-slot="card-video"]:has(> img)')?.getBoundingClientRect()
    return { box: part.getBoundingClientRect(), name: cardName(part), picture: copy, film }
  })
  return { at, parts, notes: [] }
}

/** Drawn now: a large image is decoded again, and what that takes would be missing from the beginning of its way. */
function copyOf(picture: HTMLImageElement, decodes: boolean): HTMLCanvasElement {
  const { naturalWidth, naturalHeight } = picture
  const smaller = Math.min(1, WIDEST / Math.max(1, naturalWidth))
  const copy = document.createElement("canvas")
  copy.width = Math.round(naturalWidth * smaller)
  copy.height = Math.round(naturalHeight * smaller)
  const pen = copy.getContext("2d")
  if (!pen || copy.width === 0 || copy.height === 0) return copy
  pen.drawImage(picture, 0, 0, copy.width, copy.height)
  if (!decodes) return copy
  try {
    // Drawing alone is put off, until somebody asks for a pixel.
    pen.getImageData(0, 0, 1, 1)
  } catch {
    // Some SVGs may not be read. They are drawn all the same.
  }
  return copy
}

/** What the card of a file or a text, or a video, says that it is called, in the composer and in the talk. */
export const cardName = (card: Element): string | undefined =>
  card.querySelector(':is([data-slot="attached-file"], [data-slot="video-name"]) [title]')?.getAttribute("title") ??
  undefined
