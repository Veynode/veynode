import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query"
import { sizeOf } from "@veynode/chat/log"
import type { FileContent } from "@veynode/protocol"
import { Button, IconSwap, saveFile, sharesFile, Spinner } from "@veynode/ui"
import { DownloadIcon, ShareIcon } from "lucide-react"

import { bringFile, mediaShareQuery } from "../../../data/media"
import { splitPath } from "../paths"
import { srcOf } from "./FilePicture"
import { savedAs, tooLarge } from "./saved-as"

type Saved = { sessionId: string; path: string; file: FileContent }
type SaveFileProps = Saved & {
  /** With its word: there is nothing else to do with the file. */
  isMain?: boolean
}

/** What saves a file of the chat's computer on this device. Undefined where that is not possible. */
export function useSaveFile({ sessionId, path, file }: Saved) {
  const queries = useQueryClient()
  const name = splitPath(path)[0]
  const whole = savedAs(file)
  const mutationKey = ["file-save", sessionId, path]
  // The version that is on its way: also after the person was in another tab, or the file has changed meanwhile.
  const [coming] = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: ({ state }) => state.variables as string,
  })
  const isComing = coming !== undefined
  const { data: share = 0 } = useQuery(mediaShareQuery(sessionId, path, coming ?? file.version))
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: async (version: string) =>
      file.kind === "picture" ? srcOf(file) : bringFile(queries, sessionId, path, { version, ...whole! }),
    // It does not wait for the sheet: until that is closed the file would still seem to be on its way.
    onSuccess: (src) => void saveFile({ src, name }),
  })
  if (!whole || tooLarge(file)) return undefined
  const shares = sharesFile(name, whole.mimeType)
  return {
    shares,
    label: shares ? "Share" : "Save",
    icon: (
      <IconSwap
        shown={isComing ? "coming" : "there"}
        icons={{ coming: <Spinner />, there: shares ? <ShareIcon /> : <DownloadIcon /> }}
      />
    ),
    isComing,
    done: <span className="tabular-nums">{Math.floor(share * 100)}%</span>,
    size: sizeOf(whole.bytes),
    save: () => mutate(file.version),
  }
}

export function SaveFile({ isMain = false, ...saved }: SaveFileProps) {
  const saving = useSaveFile(saved)
  if (!saving) return null
  const { label, icon, isComing, done, size, save } = saving
  if (isMain)
    return (
      <Button variant="outline" size="sm" aria-label={label} disabled={isComing} onClick={save}>
        {icon} {isComing ? done : `${label} ${size}`}
      </Button>
    )
  return (
    <Button
      variant="ghost"
      size={isComing ? "sm" : "icon-sm"}
      aria-label={label}
      title={label}
      disabled={isComing}
      onClick={save}
    >
      {icon} {isComing && saved.file.kind !== "picture" && done}
    </Button>
  )
}
