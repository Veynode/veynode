import { type CSSProperties, useState } from "react"

import { alertDrawing, type StickerColor, type StickerKind } from "./art"
import { Sticker, StickerSvg } from "./Sticker"

const SIZE = 40

type Shown = { key: string; sticker: StickerKind | undefined; color: StickerColor | undefined }

/**
 * What a toast is about, or a card that says the same in its place, with a red mark if it went wrong. `Toaster` takes
 * it as its `picture`. `size`: larger, where it stands in the place of a page. As it becomes another sticker, the old one
 * is peeled off and the new one stuck on.
 */
export function ToastSticker({
  sticker,
  color,
  failed,
  size = SIZE,
}: {
  sticker: StickerKind | undefined
  color?: StickerColor | undefined
  failed: boolean
  size?: number
}) {
  /** Empty while there is none. */
  const key = sticker ? `${sticker} ${color ?? ""}` : failed ? "alert" : ""
  const [[now, was], setShown] = useState<[Shown, Shown?]>(() => [{ key, sticker, color }])
  if (now.key !== key) setShown([{ key, sticker, color }, now])
  if (!key) return null

  const picture = ({ sticker, color }: Shown) =>
    sticker ? <Sticker kind={sticker} color={color} size={size} /> : <StickerSvg {...alertDrawing} size={size} />
  return (
    <span data-slot="toast-picture" style={{ "--picture": `${size}px` } as CSSProperties}>
      {was?.key && (
        <span key={`out ${was.key}`} data-slot="toast-sticker" data-swap="out">
          {picture(was)}
        </span>
      )}
      <span key={`in ${key}`} data-slot="toast-sticker" data-swap={was ? "in" : undefined}>
        {picture({ key, sticker, color })}
      </span>
      {sticker && failed && <span data-slot="toast-badge">!</span>}
    </span>
  )
}
