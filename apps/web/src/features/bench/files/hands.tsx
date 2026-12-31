import type { Session } from "@veynode/protocol"
import { ContextMenu, ContextMenuTrigger, copyText, DropdownMenuContent, DropdownMenuItem } from "@veynode/ui"
import { useMode } from "@veynode/navigation/react"
import { type PointerEvent, type ReactNode, type SyntheticEvent, useRef, useState } from "react"

import { usePlace } from "../../../data/node"
import { placeKey } from "../../../data/nodes"
import { askMenu, hold, isHolding } from "../disk/held"
import { canBrowse } from "../disk/queries"
import { give, usePut } from "../disk/transfer"
import { useOpenTab } from "../use-tabs"
import { useTalk } from "../use-talk"

/** The rows of a chat's files are dragged as those of a whole computer: into a chat, a folder, a tab or a screen. */
export function useHoldFile({ id, cwd }: Session) {
  const from = placeKey(usePlace(id))
  const put = usePut()
  // A finger scrolls there, and there is nothing beside the files to drag them to.
  if (useMode() === "stack") return undefined
  return (path: string, isFolder: boolean) => (e: PointerEvent<HTMLElement>) => {
    const at = `${cwd}/${path}`
    hold(
      e,
      () => ({ held: { from, paths: [at] }, folders: isFolder ? [at] : [] }),
      (held, target) => {
        if ("chat" in target) give(held, target.chat)
        else void put(held, target.spot)
      },
      askMenu,
    )
  }
}

/** The menu of the row that was pressed. */
export function WithMenu({ session: { id, cwd, agent }, children }: { session: Session; children: ReactNode }) {
  const place = usePlace(id)
  const from = placeKey(place)
  const open = useOpenTab(id)
  const talk = useTalk()
  const pressed = useRef<{ path: string; folder: boolean }>(undefined)
  const [row, setRow] = useState<{ path: string; folder: boolean }>()
  const press = ({ target }: SyntheticEvent) => {
    const element = (target as Element).closest<HTMLElement>("[data-file]")
    pressed.current = element
      ? { path: `${cwd}/${element.dataset.file}`, folder: element.ariaExpanded !== null }
      : undefined
  }
  return (
    <ContextMenu
      onOpenChange={(opens, details) => {
        if (!opens) return
        if (isHolding() || !pressed.current) return details.cancel()
        setRow(pressed.current)
      }}
    >
      <ContextMenuTrigger
        className="flex min-h-0 flex-1 flex-col"
        onPointerDownCapture={press}
        onContextMenuCapture={press}
      >
        {children}
      </ContextMenuTrigger>
      {talk.mark}
      {row && (
        <DropdownMenuContent className="w-52">
          {agent !== undefined && !row.folder && (
            <DropdownMenuItem
              onClick={() => {
                give({ from, paths: [row.path] }, id)
                talk.show()
              }}
            >
              Add to this chat
            </DropdownMenuItem>
          )}
          {(!row.folder || canBrowse(place)) && (
            <DropdownMenuItem
              onClick={() => open(row.folder ? { kind: "disk", path: row.path } : { kind: "file", path: row.path })}
            >
              Open in a new tab
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => void copyText(row.path)}>Copy path</DropdownMenuItem>
        </DropdownMenuContent>
      )}
    </ContextMenu>
  )
}
