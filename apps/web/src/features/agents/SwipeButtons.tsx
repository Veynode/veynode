import { ArchiveIcon, PinIcon, PinOffIcon } from "lucide-react"

import { NAMES } from "./SessionActions"

/** What a swipe brings out behind the row of a chat: what is done most, the rest is in its dialog. */
export function SwipeButtons(props: {
  pin: { isPinned: boolean; change: () => void } | undefined
  archive: (() => void) | undefined
  /** Letting go of the row archives it. */
  isFull: boolean
}) {
  const { pin, archive, isFull } = props
  return (
    <span data-part="swipe" data-full={isFull || undefined}>
      {pin && (
        <button type="button" onClick={pin.change}>
          {pin.isPinned ? <PinOffIcon /> : <PinIcon />}
          {pin.isPinned ? NAMES.unpin : NAMES.pin}
        </button>
      )}
      {archive && (
        <button type="button" data-main onClick={archive}>
          <ArchiveIcon />
          {NAMES.archive}
        </button>
      )}
    </span>
  )
}
