import { useMode } from "@veynode/navigation/react"
import { type Dispatch, type SetStateAction, useEffectEvent, useLayoutEffect, useState } from "react"

/** So long the other layout may take to be there. Later the person has left it, and it begins anew. */
const KEPT_MS = 1000

const kept = new Map<string, { value: unknown; mode: string }>()

/**
 * State that goes along into another layout: a small iPad that is turned has all fields anew, and what is half written
 * in them would be gone. `key`: what it belongs to. `isWritten`: false for what need not go along.
 */
export function useKept<T>(
  key: string,
  first: T,
  isWritten: (value: T) => boolean = (value) => value !== first,
): [T, Dispatch<SetStateAction<T>>] {
  const mode = useMode()
  const [value, setValue] = useState(first)
  const leave = useEffectEvent((of: string) => {
    if (!isWritten(value)) return
    const it = { value, mode }
    kept.set(of, it)
    setTimeout(() => kept.get(of) === it && kept.delete(of), KEPT_MS)
  })
  const take = useEffectEvent((of: string) => {
    const it = kept.get(of)
    kept.delete(of)
    // In the same layout it was left, and is begun anew.
    if (it && it.mode !== mode) setValue(it.value as T)
  })
  // The old one goes before this runs in the new one.
  useLayoutEffect(() => {
    take(key)
    return () => leave(key)
  }, [key])
  return [value, setValue]
}
