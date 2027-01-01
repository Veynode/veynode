import { type BenchTab } from "@veynode/protocol"
import { useMode, useOfStack } from "@veynode/navigation/react"
import { useAtom, useSetAtom } from "jotai"
import { useEffect, useLayoutEffect, useMemo, useRef } from "react"

import { usePlaces } from "../../data/node"
import type { Place } from "../../data/nodes"
import { GLOBAL, isGlobal, useAppNavigator } from "../../navigation"
import { connected } from "../../shell/connected"
import { tell } from "../../shell/tell"
import { type Beside, putBeside } from "./beside"
import { closeTabs } from "./close-tabs"
import { writeInBlank } from "./blank-field"
import { allOf, BLANK, blankAtom, type GlobalTab, isBlank, tabsOf, useBringGlobalTab, WHOLE } from "./global-tabs"
import { nextTab, placeAmongAll, placeAmongOwn } from "./next-tab"
import { keepRecent, recentOf, useRecent } from "./recent-tabs"
import {
  afterClosing,
  arrange,
  type Arrangement,
  isSplit,
  moveOver,
  panesOf,
  paneWith,
  type Path,
  resize,
  type Side,
  splitOff,
} from "./split"
import { tabIn } from "./tab-menu"
import { keepSplit, useSplit } from "./use-split"
import { takeHere, useIsHere } from "./window-tabs"

/** Where one was last closed. */
let lastClosed: string | undefined

/** Those of `kept` whose computer has not said yet what it has. They have their pane again once it does. */
function stillAway(kept: Arrangement | undefined, places: Place[]): string[] {
  const said = places.flatMap(({ view }) => (view.global ? [view.global.session.id] : []))
  if (!kept || (places.length > 0 && said.length === places.length)) return []
  return panesOf(kept.layout)
    .flatMap(({ tabs }) => tabs)
    .filter((key) => !isBlank(key) && !said.includes(tabIn(key).sessionId))
}

/** Goes to the blank tab there, which is a new one unless there is one. */
export function useAddGlobalBlank() {
  const navigator = useAppNavigator()
  const setBlank = useSetAtom(blankAtom)
  return () => {
    const { stack, search } = navigator.getState()
    const isHere = stack.some(isGlobal)
    if (isHere && isBlank(new URLSearchParams(search).get("tab") ?? undefined)) return writeInBlank()
    setBlank(true)
    navigator.to(GLOBAL, {}, { search: { tab: BLANK.key }, replace: isHere })
  }
}

/** The tabs of Global that this window shows as one strip, and the one in front: the address says which. */
export function useGlobalTabs() {
  const navigator = useAppNavigator()
  const places = usePlaces()
  const isHere = useOfStack(({ stack }) => stack.some(isGlobal))
  const bring = useBringGlobalTab()
  const addBlank = useAddGlobalBlank()
  const [hasBlank, setBlank] = useAtom(blankAtom)
  // While its page slides away the address is another's.
  const named = useOfStack(({ stack, search }) =>
    stack.some(isGlobal) ? (new URLSearchParams(search).get("tab") ?? undefined) : undefined,
  )
  const blank = hasBlank || isBlank(named)
  const isInWindow = useIsHere()
  const tabs = useMemo(() => {
    const here = allOf(places).filter(({ key }) => isInWindow(key))
    return blank ? [...here, BLANK] : here
  }, [places, blank, isInWindow])
  const phone = useMode() === "stack"
  const kept = useSplit(WHOLE)
  const keys = useMemo(() => tabs.map(({ key }) => key), [tabs])
  const split = phone ? undefined : kept
  const { all, now } = useMemo(() => {
    const away = stillAway(split, places)
    const all = arrange(split, away.length ? [...keys, ...away] : keys, named)
    return { all, now: away.length ? arrange(all, keys, named) : all }
  }, [split, keys, places, named])
  const { layout, used } = now
  const keeps = isHere && !phone && places.length > 0
  useEffect(() => {
    if (keeps) keepSplit(WHOLE, all)
  }, [keeps, all])
  // For an address that names none, or one that is closed.
  const recent = useRecent(WHOLE)
  const indexed = useMemo(() => new Map(tabs.map((tab) => [tab.key, tab])), [tabs])
  const byKey = (key: string | undefined) => (key === undefined ? undefined : indexed.get(key))
  /** It may be on a computer that has not said yet what it has. */
  const isComing =
    named !== undefined && !byKey(named) && places.some(({ view }) => view.status === "connecting" && !view.global)
  // Nobody comes to a sign-in by chance: that would take its page from the device where it goes on.
  const usual = tabs.find(({ tab }) => tab.kind !== "web" || tab.signIn?.is !== "going")
  const front = isComing
    ? undefined
    : (byKey(named) ??
      (isSplit(layout) ? byKey(panesOf(layout).find(({ id }) => id === used)?.front) : undefined) ??
      byKey(recent.find(byKey)) ??
      usual)
  const frontKey = front?.key
  useEffect(() => {
    if (frontKey !== undefined) keepRecent(WHOLE, frontKey)
  }, [frontKey])

  const go = (key: string | undefined) =>
    navigator.to(GLOBAL, {}, { ...(key !== undefined && { search: { tab: key } }), replace: true })
  /** The one the address named while this window had it. */
  const had = useRef<string>(undefined)
  // A link may lead to a tab that another window has. One that was taken from here is not taken back.
  useLayoutEffect(() => {
    if (named === undefined || isBlank(named)) return
    if (isInWindow(named)) had.current = named
    else if (had.current === named) go(frontKey)
    else takeHere(named)
  })
  const keysOf = (all: GlobalTab[]) => all.map(({ key }) => key)
  /** Another tab comes to the front, where one of these was. */
  const goOnWithout = (removed: string[]) => {
    let next: string | undefined
    if (isSplit(layout)) {
      const closed = new Set(removed)
      const closing = afterClosing(now, removed, recentOf(WHOLE))
      keepSplit(WHOLE, closing)
      const after = arrange(
        closing,
        keys.filter((key) => !closed.has(key)),
        undefined,
      )
      next = panesOf(after.layout).find(({ id }) => id === after.used)?.front
    } else next = nextTab(keys, frontKey, removed, recentOf(WHOLE))
    if (next !== frontKey) go(next)
  }
  /** Those of them that can be closed now, by computer. */
  const closable = (keys: string[]) => {
    const closed = new Set(keys)
    return places.flatMap((place) => {
      const closing = tabsOf(place).filter(({ key }) => closed.has(key))
      return closing.length > 0 && connected(place.node) ? [{ place, closing }] : []
    })
  }
  const drop = (keys: string[]) => {
    if (keys.some(isBlank)) setBlank(false)
    const all = closable(keys).map(({ place, closing }) => {
      const { sessionId } = closing[0]!
      return { place, sessionId, tabs: closing.map(({ tab }) => tab) }
    })
    if (all.length === 0) return
    lastClosed = all.at(-1)!.sessionId
    closeTabs(all)
  }
  const closers = places.filter(({ view }) => view.global?.bench.canReopen)
  const closer = closers.find(({ view }) => view.global?.session.id === lastClosed) ?? closers[0]
  const put = (next: Arrangement, key: string) => {
    keepSplit(WHOLE, next)
    go(key)
  }
  return {
    tabs,
    front,
    isComing,
    /** As beside a chat. */
    panes: panesOf(layout).map((pane) => ({
      id: pane.id,
      tabs: pane.tabs === keys ? tabs : pane.tabs.flatMap((key) => byKey(key) ?? []),
      front: pane.id === used ? front : byKey(pane.front),
    })),
    layout,
    used,
    /** Whether a pane of this tab alone could be split: there is only one blank tab, which would stay there. */
    canSplit: (key: string, pane: number) =>
      paneWith(now, key)?.id !== pane ||
      paneWith(now, key)!.tabs.length > 1 ||
      (!isBlank(key) && !tabs.some((tab) => isBlank(tab.key))),
    splitOff: (key: string, side: Side, beside: number) => {
      const pane = paneWith(now, key)
      if (pane?.id !== beside || pane.tabs.length > 1) return put(splitOff(now, key, beside, side), key)
      setBlank(true)
      put(splitOff(now, key, beside, side, BLANK.key), key)
    },
    /** One that was just opened. */
    putBeside: (key: string, beside: Beside, joins?: boolean) => put(putBeside(now, key, beside, joins), key),
    moveOver: (key: string, to: number) => put(moveOver(now, key, to), key),
    resize: (path: Path, share: number) => keepSplit(WHOLE, { ...now, layout: resize(layout, path, share) }),
    canReopen: closer !== undefined,
    select: go,
    addBlank,
    close: (keys: string[]) => {
      goOnWithout([...closable(keys).flatMap(({ closing }) => keysOf(closing)), ...keys.filter(isBlank)])
      drop(keys)
    },
    /** The same, and the address stays: the grid is over the page, and says itself where to go on. */
    closeInGrid: drop,
    reopen: () => {
      const sessionId = closer?.view.global?.session.id
      if (!closer || sessionId === undefined || !connected(closer.node)) return
      closer.node.request("bench/reopen", { sessionId }).then(bring(sessionId), tell)
    },
    /** Each computer keeps the order of its own: `to` is among those of its pane. */
    move: (key: string, to: number) => {
      const place = places.find((one) => tabsOf(one).some((tab) => tab.key === key))
      if (!place?.view.global || !connected(place.node)) return
      const { session, bench } = place.view.global
      const own = tabsOf(place).filter((tab) => isInWindow(tab.key))
      const strip = placeAmongAll(keys, paneWith(now, key)?.tabs ?? keys, key, to)
      const at = placeAmongOwn(keys, keysOf(own), key, strip)
      const { id } = byKey(key)!.tab
      const ids = (all: BenchTab[]) => all.map((tab) => tab.id)
      const among = placeAmongAll(ids(bench.tabs), ids(own.map(({ tab }) => tab)), id, at)
      void place.node.moveTab(session.id, id, among).catch(tell)
    },
    /** It goes to a chat, which the caller sees to. */
    letGo: (key: string) => goOnWithout([key]),
  }
}
