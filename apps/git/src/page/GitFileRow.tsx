import { FileRow } from "@veynode/ui"
import type { ComponentProps } from "react"

import { ChangedFile } from "./ChangedFile"
import { ChatFile } from "./ChatFile"
import { ConflictFile } from "./ConflictFile"
import { foldOf } from "./store"

type FileProps =
  | ComponentProps<typeof ChangedFile>
  | ({ scope: "chat" } & ComponentProps<typeof ChatFile>)
  | ({ scope: "conflict" } & ComponentProps<typeof ConflictFile>)

/** Mount a remembered open file immediately so its diff contributes to scroll restoration. */
export function GitFileRow({ index, ...props }: FileProps & { index: number }) {
  const {
    scope,
    file: { path },
    defaultOpen,
  } = props
  return (
    <FileRow index={index} path={path} open={defaultOpen || !!foldOf(`${scope} ${path}`)}>
      {props.scope === "chat" ? (
        <ChatFile file={props.file} defaultOpen={defaultOpen} />
      ) : props.scope === "conflict" ? (
        <ConflictFile file={props.file} sides={props.sides} defaultOpen={defaultOpen} />
      ) : (
        <ChangedFile {...props} />
      )}
    </FileRow>
  )
}
