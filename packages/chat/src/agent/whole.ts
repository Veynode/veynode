import { createContext, use, useEffect, useRef, useState } from "react"

import { useKept } from "../parts/kept"
import type { ToolItem, Whole } from "./timeline"

/** Reads the long texts of a call, which its item is without. */
export type ReadWhole = (call: ToolItem) => Promise<Whole>

export const WholeContext = createContext<ReadWhole | null>(null)

type Read = Record<string, { more: number; is: Whole }>
const NONE: Read = {}

const filled = (calls: ToolItem[], read: Read): ToolItem[] =>
  calls.map((call) => {
    const { more, is } = read[call.id] ?? {}
    return is && more === call.more ? { ...call, ...is, more: undefined } : call
  })

const isSame = (a: ToolItem[], b: ToolItem[]) => a.length === b.length && a.every((call, i) => call === b[i])

/**
 * For a line that opens to what calls brought back: reads what is not here once the person wants to see it. `open`: it
 * is there, or there is a reason why not. So the panel glides to the height it has when it starts. `name` tells it from
 * the others in its row.
 */
export function useWhole(
  name: string,
  calls: ToolItem[],
  wanted: boolean,
): { calls: ToolItem[]; open: boolean; error: string | undefined } {
  const readWhole = use(WholeContext)
  const [read, setRead] = useKept(`${name} whole`, NONE)
  const [failed, setFailed] = useState<{ missing: string; message: string }>()
  const left = calls.filter(({ id, more }) => more !== undefined && read[id]?.more !== more)
  const missing = left.map(({ id, more }) => `${id} ${more}`).join()
  const error = missing !== "" && failed?.missing === missing ? failed.message : undefined
  const whole = filled(calls, read)

  const newest = useRef({ left, setRead })
  useEffect(() => {
    newest.current = { left, setRead }
  })
  useEffect(() => {
    // One that failed is asked for again the next time.
    if (!wanted) setFailed(undefined)
    if (!wanted || missing === "") return
    let here = true
    const asked = newest.current.left
    const all = readWhole
      ? Promise.all(asked.map(async (call) => [call.id, { more: call.more!, is: await readWhole(call) }] as const))
      : Promise.reject(new Error("It is not kept here"))
    all.then(
      (found) => here && newest.current.setRead((before) => ({ ...before, ...Object.fromEntries(found) })),
      (reason: unknown) =>
        here && setFailed({ missing, message: reason instanceof Error ? reason.message : String(reason) }),
    )
    return () => {
      here = false
    }
  }, [wanted, missing, readWhole])

  const ready = missing === "" || error !== undefined
  const [open, setOpen] = useState(wanted && ready)
  if (open !== wanted && (!wanted || ready)) setOpen(wanted)
  // A call lets go of its texts when it ends. What is open shows them until they are here again.
  // By what they were made of: `whole` is another list each time.
  const [seen, setSeen] = useState({ calls, read })
  if (missing === "" && wanted && (seen.read !== read || !isSame(seen.calls, calls))) setSeen({ calls, read })
  const shown = open && missing !== "" && error === undefined ? filled(seen.calls, seen.read) : whole
  return { calls: shown, open, error }
}
