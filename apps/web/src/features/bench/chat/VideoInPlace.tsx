import { useQuery } from "@tanstack/react-query"
import { usePage } from "@veynode/navigation/react"
import { useEffect, useRef } from "react"

import { GoesOn, useMedia } from "../file/FileMedia"
import { mediaIn, noPreview } from "../file/no-preview"
import { fileQuery } from "../queries"

/** A video that plays in the talk itself. It stops when it is out of sight, and waits there for a press. */
export function VideoInPlace({ chat, path, pressed }: { chat: string; path: string; pressed: boolean }) {
  const { active } = usePage()
  const { data, error } = useQuery(fileQuery(chat, path))
  const file = data && mediaIn(data, path)
  const { waiting, ...media } = useMedia(chat, path, file)
  const why = file ? undefined : data ? noPreview(data, path) : error?.message
  const at = `${chat}:${path}:${file?.version}`

  const room = useRef<HTMLDivElement>(null)
  // The button that was pressed is gone, and the keyboard goes on from here.
  useEffect(() => {
    if (pressed) room.current?.focus({ preventScroll: true })
  }, [pressed])
  useEffect(() => {
    const pause = () => {
      const video = room.current?.querySelector("video")
      // On the whole screen, or in a small window of its own, it is seen all the same.
      if (video && ![document.fullscreenElement, document.pictureInPictureElement].includes(video)) video.pause()
    }
    if (!active) return pause()
    const sight = new IntersectionObserver((seen) => !seen.at(-1)!.isIntersecting && pause())
    sight.observe(room.current!)
    return () => sight.disconnect()
  }, [active])

  return (
    <div ref={room} tabIndex={-1} className="grid size-full place-items-center outline-none">
      <GoesOn key={at} at={at} {...media} waiting={why ?? waiting} autoPlay={pressed} />
    </div>
  )
}
