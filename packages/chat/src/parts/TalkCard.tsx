import { type StickerColor, type StickerKind, ToastSticker } from "@veynode/ui"
import type { ReactNode } from "react"

/**
 * A card in the talk that says how work stands, as a toast is one: the sticker of the thing it is about, with a red mark
 * if it went wrong, what it is, and a quiet line. What more there is goes under that, and last a `CardLine`.
 */
export function TalkCard({
  sticker,
  color,
  failed,
  title,
  detail,
  oneLine = false,
  children,
}: {
  sticker: StickerKind | undefined
  color?: StickerColor | undefined
  failed: boolean
  title: ReactNode
  detail?: ReactNode
  /** Its words change as the work goes on: each is one line and cut, so that the card stays as high. */
  oneLine?: boolean
  children?: ReactNode
}) {
  return (
    <div data-slot="talk-card" data-one-line={oneLine ? "" : undefined}>
      <div data-slot="talk-card-head">
        <ToastSticker sticker={sticker} color={color} failed={failed} />
        <div className="min-w-0 flex-1">
          <p data-slot="talk-card-title">{title}</p>
          {detail && <p data-slot="talk-card-detail">{detail}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}
