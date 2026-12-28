/**
 * What was in the composer beside the words when they were sent: where each was, what it was called, and its picture if
 * it was only that.
 */
export type Leaving = {
  at: number
  parts: { box: DOMRect; name: string | undefined; picture: HTMLCanvasElement | undefined }[]
}

/** As wide as a picture gets in the talk on a phone, in its pixels. */
const WIDEST = 720

/** To be asked while they are still there. */
export const leavingFrom = (composer: Element): Leaving => ({
  at: performance.now(),
  parts: [...composer.querySelectorAll("[data-attached]")].map((part) => {
    const picture = part.querySelector<HTMLImageElement>(":scope > [data-picture] > img")
    return { box: part.getBoundingClientRect(), name: cardName(part), picture: picture ? copyOf(picture) : undefined }
  }),
})

/** Drawn now, for the first frame of its way: Safari shows nothing of a large image until it has decoded it again. */
function copyOf(picture: HTMLImageElement): HTMLCanvasElement {
  const { naturalWidth, naturalHeight } = picture
  const smaller = Math.min(1, WIDEST / Math.max(1, naturalWidth))
  const copy = document.createElement("canvas")
  copy.width = Math.round(naturalWidth * smaller)
  copy.height = Math.round(naturalHeight * smaller)
  const pen = copy.getContext("2d")
  if (!pen || copy.width === 0 || copy.height === 0) return copy
  pen.drawImage(picture, 0, 0, copy.width, copy.height)
  try {
    // Drawing alone is put off, until somebody asks for a pixel.
    pen.getImageData(0, 0, 1, 1)
  } catch {
    // Some SVGs may not be read. They are drawn all the same.
  }
  return copy
}

/** What the card of a file or a text says that it is called, in the composer and in the talk. */
export const cardName = (card: Element): string | undefined =>
  card.querySelector('[data-slot="attached-file"] [title]')?.getAttribute("title") ?? undefined
