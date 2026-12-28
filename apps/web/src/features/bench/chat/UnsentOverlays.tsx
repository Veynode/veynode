import { TextBody, unsentId, wordsIn } from "@veynode/chat"
import type { OverlayComponent } from "@veynode/navigation/react"
import { mediaType } from "@veynode/protocol"
import { DialogDescription, DialogHeader, DialogTitle, MediaViewer } from "@veynode/ui"
import { useCallback, useEffect, useMemo, useState } from "react"

import { chatOf, unsent, useUnsent } from "../../../data/unsent"
import { useAppNavigator } from "../../../navigation"

/** Opens what is in a composer and not sent, by its id there: its words, or a video or a sound. */
export function useOpenUnsent(chat: string): (id: string, as: "text" | "media") => void {
  const navigator = useAppNavigator()
  return useCallback(
    (id, as) => {
      const content = unsent.of(chat).attached.find((_, i) => unsentId(i) === id)?.content
      // It is on the chat's computer, and not here.
      if (content?.type === "path") navigator.openOverlay("file-media", { param: `${chatOf(chat)}:${content.path}` })
      else navigator.openOverlay(as === "text" ? "unsent-text" : "unsent-media", { param: `${chat}:${id}` })
    },
    [navigator, chat],
  )
}

/** The overlays are about `<chat>:<id>`. */
function useAttached(param = "") {
  const [chat = "", id = ""] = param.split(":")
  return useUnsent(chat)[0].attached.find((_, i) => unsentId(i) === id)
}

const GONE = "This is not in the message any more"

export const UnsentTextDialog: OverlayComponent = ({ overlay }) => {
  const one = useAttached(overlay.param)
  const words = useMemo(() => one && wordsIn(one), [one])
  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate">{one?.name ?? "Not there"}</DialogTitle>
        <DialogDescription>{one ? one.detail : GONE}</DialogDescription>
      </DialogHeader>
      {one && words && <TextBody name={one.name} {...words} />}
    </>
  )
}

export const UnsentMediaOverlay: OverlayComponent = ({ overlay, close, closing, onGone }) => {
  const one = useAttached(overlay.param)
  const content = one?.content.type === "file" ? one.content : undefined
  const type = mediaType(one?.name ?? "") ?? ""
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!content) return
    const url = URL.createObjectURL(new Blob([Uint8Array.fromBase64(content.data)], { type }))
    setSrc(url)
    return () => {
      setSrc(undefined)
      URL.revokeObjectURL(url)
    }
  }, [content, type])
  return (
    <MediaViewer
      src={src}
      kind={type.startsWith("audio/") ? "audio" : "video"}
      name={one?.name ?? ""}
      waiting={content ? null : GONE}
      onClose={close}
      closing={closing}
      onGone={onGone}
    />
  )
}
