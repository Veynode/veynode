import type { FaceLook } from "./look"
import { useFace } from "./use-face"

/** A plain face for choosing between looks: the whole head shown (no peeking), no sticker. */
export function FaceThumb({ look, size = 30 }: { look: FaceLook; size?: number | undefined }) {
  const svg = useFace(look, { animated: false, lean: true })
  return (
    <span
      aria-hidden
      className="block shrink-0 [&>svg]:size-full"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
