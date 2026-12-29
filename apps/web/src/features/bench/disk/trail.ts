import { atom, useAtom } from "jotai"
import { useEffect } from "react"

import type { Spot } from "./where"

/** The folders a tab has shown, one after another, and which of them it shows. */
export type Trail = { all: Spot[]; at: number }
const MOST = 50

const isSame = (a: Spot | undefined, b: Spot) => a?.on === b.on && a.path === b.path

/** The tab shows this one. What it had gone back from is then forgotten, but not by going back itself. */
export function visit(now: Trail | undefined, spot: Spot): Trail {
  if (!now) return { all: [spot], at: 0 }
  if (isSame(now.all[now.at], spot)) return now
  const all = [...now.all.slice(0, now.at + 1), spot].slice(-MOST)
  return { all, at: all.length - 1 }
}

/** By tab. Other pages show the same tab, each with its own. */
const trailsAtom = atom<ReadonlyMap<string, Trail>>(new Map())

/** Back and forward through them. Undefined: there is none. */
export function useTrail(tab: string, spot: Spot | undefined, go: (to: Spot) => void) {
  const [trails, setTrails] = useAtom(trailsAtom)
  const { on, path } = spot ?? {}
  useEffect(() => {
    if (on === undefined || path === undefined) return
    setTrails((all) => {
      const next = visit(all.get(tab), { on, path })
      return next === all.get(tab) ? all : new Map(all).set(tab, next)
    })
  }, [tab, on, path, setTrails])
  const trail = trails.get(tab)
  const by = (step: 1 | -1) => {
    const to = trail?.all[trail.at + step]
    if (!trail || !to) return undefined
    return () => {
      setTrails((all) => new Map(all).set(tab, { ...trail, at: trail.at + step }))
      go(to)
    }
  }
  /** What brings the tab back to where it is now, as if it had never been elsewhere. */
  const keep = () =>
    spot &&
    (() => {
      if (trail) setTrails((all) => new Map(all).set(tab, trail))
      go(spot)
    })
  return { back: by(-1), forward: by(1), keep }
}
