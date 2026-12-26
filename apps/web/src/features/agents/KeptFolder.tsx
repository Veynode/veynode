import { useMutation } from "@tanstack/react-query"
import type { Folder } from "@veynode/protocol"
import { Button } from "@veynode/ui"
import { useEffect, useState } from "react"

import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { folderName } from "./folder-name"

/** Else a folder is there at once. */
const ASKS_MS = 1_000
/** What macOS keeps from programs until the person allows it. */
const KEPT = /^\/Users\/[^/]+\/(Desktop|Documents|Downloads|Library)(\/|$)|^\/Volumes\//

/** What macOS calls it, which knows no folders inside. */
const keptName = (path: string) => KEPT.exec(path)?.[1] ?? folderName(path)

/** The folder about which macOS seems to ask the person now, at that computer: until they answer, nothing comes of it. */
export function useAskedByMac({ view }: Place, path: string | undefined, isOpening: boolean): string | undefined {
  const [late, setLate] = useState<string>()
  const about = isOpening && view.system === "mac" && path !== undefined && KEPT.test(path) ? path : undefined
  useEffect(() => {
    if (about === undefined) return
    const timer = setTimeout(() => setLate(about), ASKS_MS)
    return () => {
      clearTimeout(timer)
      setLate(undefined)
    }
  }, [about])
  return late
}

/** What stands between Veynode and a folder on a Mac, and what the person can do about it. Mostly nothing. */
export function KeptFolder({
  place,
  folder,
  asks,
  className,
}: {
  place: Place
  folder: Folder | undefined
  /** See `useAskedByMac`. */
  asks: string | undefined
  className: string
}) {
  const open = useMutation(nodeMutation("disk/settings", place.node))
  const { isHere, name } = place
  if (asks !== undefined)
    return (
      <p role="status" className={`${className} text-sm text-muted-foreground`}>
        macOS asks {isHere ? "you" : `on ${name}`} whether Veynode may use {keptName(asks)}. This goes on once you allow
        it
        {isHere ? "" : " there"}.
      </p>
    )
  if (!folder?.isKept) return null
  return (
    <div className={`${className} flex flex-col items-start gap-3 text-sm`}>
      <p className="text-muted-foreground">
        macOS does not let Veynode use this folder. In its settings, open Veynode and turn on {keptName(folder.path)}.
      </p>
      <Button size="sm" busy={open.isPending} onClick={() => open.mutate({ only: "folders" })}>
        {isHere ? "Open settings" : `Open settings on ${name}`}
      </Button>
    </div>
  )
}
