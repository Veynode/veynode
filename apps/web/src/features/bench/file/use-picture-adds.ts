import type { PictureViewer } from "@veynode/ui"
import type { ComponentProps } from "react"

import { useAnySession } from "../../../data/node"
import { unsent } from "../../../data/unsent"

/** How a picture on the whole screen gets into the chat of this session, with or without lines drawn on it. */
export function usePictureAdds(sessionId: string): Pick<ComponentProps<typeof PictureViewer>, "onAdd" | "marked"> {
  // A session that is a terminal has nobody to tell.
  if (useAnySession(sessionId)?.agent === undefined) return {}
  const add = (file: File, from: DOMRect) => unsent.addMade(sessionId, file, from)
  return { onAdd: add, marked: { word: "Add to Context", take: (file, _, from) => add(file, from) } }
}
