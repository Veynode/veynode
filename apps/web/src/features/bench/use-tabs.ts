import { useMutation } from "@tanstack/react-query"
import { type BenchTab, canSend, OWN_APPS, type OwnApp, type Params } from "@veynode/protocol"
import { useMode, useStackState } from "@veynode/navigation/react"
import { useCallback, useEffect, useMemo } from "react"

import { nodes, useOfSession, usePlace } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { connected } from "../../shell/connected"
import { useOpenTabThere } from "../../shell/server-sign-in"
import { tell } from "../../shell/tell"
import { type Beside, putBeside } from "./beside"
import { writeInBlank } from "./blank-field"
import { canBrowse } from "./disk/queries"
import { closeTabs } from "./close-tabs"
import { keepFront, lastFrontOf } from "./front-tab"
import { nextTab, placeAmongAll } from "./next-tab"
import { usePoint } from "./pointed"
import { keepRecent, recentOf } from "./recent-tabs"
import { globalOf, sendTab } from "./send-tab"
import {
  afterClosing,
  arrange,
  type Arrangement,
  moveBelow,
  moveOver,
  paneWith,
  type Path,
  resize,
  shownPanes,
  type Side,
  splitOff,
} from "./split"
import { isInGrid } from "./tab-menu"
import { useAddGlobalBlank, useBringGlobalTab } from "./use-global"
import { keepSplit, useSplit } from "./use-split"

type Wanted =
  | { kind: "blank" }
  | { kind: "terminal"; instead?: string | undefined; for?: "browser"; signsInTo?: string }
  | { kind: "chat"; agent?: string; chat?: string; instead?: string | undefined }
  | { kind: "details" | "plan" | "files" | "desktop"; instead?: string | undefined }
  | { kind: "own"; app: OwnApp; instead?: string | undefined }
  | { kind: "web"; url?: string | undefined; engine?: string | undefined; instead?: string | undefined }
  | { kind: "app"; appId: string; chat?: string | undefined }
  | { kind: "screen"; of: string; name: string; instead?: string | undefined }
  | { kind: "entry"; server: string; of?: string | undefined; tool: string; instead?: string | undefined }
  | { kind: "disk"; path: string; of?: string | undefined; instead?: string | undefined }
  | { kind: "file"; path: string; chosen?: true; preview?: true; instead?: string | undefined }

const KINDS: Record<BenchTab["kind"], true> = {
  blank: true,
  details: true,
  plan: true,
  disk: true,
  files: true,
  desktop: true,
  screen: true,
  web: true,
  file: true,
  own: true,
  app: true,
  chat: true,
  terminal: true,
}
/** Not a kind that only a newer Veynode, on another computer, has. */
export const isShown = (tab: BenchTab) =>
  Object.hasOwn(KINDS, tab.kind) && (tab.kind !== "own" || OWN_APPS.includes(tab.app))

/** How many tabs are beside a session. */
export const useTabCount = (sessionId: string) =>
  useOfSession(sessionId, (view) => view.state.bench).tabs.filter(isShown).length

/**
 * Goes to a tab beside a session, and opens the bench for it. Called when the tab is asked for: what it gives goes there
 * once the tab is known, but not if the person has left the chat or closed the bench meanwhile. One of Global is on the
 * page of that. `unasked`: the page does it by itself, and not the person.
 */
export function useBringTab(sessionId: string, unasked = false) {
  const navigator = useAppNavigator()
  const isInGlobal = usePlace(sessionId).view.global?.session.id === sessionId
  const bringThere = useBringGlobalTab()
  return useCallback(() => {
    if (isInGlobal) return bringThere(sessionId)
    const isOpen = () => navigator.getState().stack.some(isBench)
    const wasOpen = isOpen()
    return (tab: string) => {
      if (!unasked) nodes.of(sessionId).node.keepTab(sessionId, tab)
      const isHere = navigator.getState().stack.some(({ params }) => params.sessionId === sessionId)
      if (isHere && (!wasOpen || isOpen()))
        navigator.to(sessionPages.bench, { sessionId }, { search: { tab }, replace: isOpen() })
    }
  }, [navigator, sessionId, isInGlobal, bringThere, unasked])
}

/** Takes a tab from its session, or from Global, to a chat, and goes there. */
export function useSendTab() {
  const navigator = useAppNavigator()
  return (from: string, tab: BenchTab, to: string) => {
    const { node } = nodes.of(from)
    if (!connected(node)) return
    const go = (id: string) => {
      const { stack } = navigator.getState()
      const isThere = stack.some(({ params }) => params.sessionId === to)
      const replace = isThere && stack.some(isBench)
      navigator.to(sessionPages.bench, { sessionId: to }, { search: { tab: id }, replace })
    }
    const sent = sendTab(from, tab, to)
    // On another computer it is a new one, which has yet to be there.
    if (nodes.of(to).node !== node) return void sent.then(go).catch(tell)
    sent.catch(tell)
    go(tab.id)
  }
}

/**
 * Opens a tab beside a session and goes to it. What comes after the answer is settled when it is asked: what was pressed
 * may be gone by then, or show another chat. `opening`: what was asked for and is not there yet.
 */
export function useOpeningTab(sessionId: string) {
  const { mutate, isPending, variables } = useMutation({
    mutationFn: useOpenTabThere(),
    onMutate: useBringTab(sessionId),
    onSuccess: (id, _params, bring) => bring(id),
  })
  const point = usePoint()
  const open = useCallback(
    (what: Wanted) => {
      if (what.kind === "file") point(sessionId, what.path)
      mutate({ sessionId, ...what } as Params<"bench/open">)
    },
    [mutate, sessionId, point],
  )
  return { open, opening: isPending ? variables : undefined }
}

export const useOpenTab = (sessionId: string) => useOpeningTab(sessionId).open

/** The sessions that get a blank tab just now: a double click makes one, and not two. */
const gettingBlank = new Set<string>()

function addBlankTo(sessionId: string, bringIt: (tab: string) => void): void {
  if (gettingBlank.has(sessionId)) return
  gettingBlank.add(sessionId)
  const { node } = nodes.of(sessionId)
  node
    .request("bench/open", { sessionId, kind: "blank" })
    .then(bringIt)
    .catch(tell)
    .finally(() => gettingBlank.delete(sessionId))
}

/** Where no tabs are shown: a blank one beside the chat that is open, or without a chat on the page of Global. */
export function useNewTab(sessionId: string | undefined) {
  const bring = useBringTab(sessionId ?? "")
  const addToGlobal = useAddGlobalBlank()
  return () => {
    if (sessionId === undefined) return addToGlobal()
    const blank = nodes
      .of(sessionId)
      .node.session(sessionId)
      .state.bench.tabs.find(({ kind }) => kind === "blank")
    if (blank) bring()(blank.id)
    else addBlankTo(sessionId, bring())
  }
}

/** A file that was only looked at has its tab for itself from now on. */
export function keepFile(sessionId: string, { path, brought }: Extract<BenchTab, { kind: "file" }>): void {
  const { node } = nodes.of(sessionId)
  if (connected(node))
    node.request("bench/open", { sessionId, kind: "file", path, ...(brought && { chosen: true }) }).catch(tell)
}

/** Shows the folder a session works in: in the tab that has it already, or else in a new one. */
export function useShowFolder(sessionId: string) {
  const place = usePlace(sessionId)
  const open = useOpenTab(sessionId)
  const bring = useBringTab(sessionId)
  return (cwd: string) => {
    const { tabs } = place.node.session(sessionId).state.bench
    const there = tabs.find((tab) => tab.kind === "disk" && tab.of === undefined && tab.path === cwd)
    if (there) bring()(there.id)
    else open(canBrowse(place) ? { kind: "disk", path: cwd } : { kind: "files" })
  }
}

/**
 * The tabs beside a session, which the node keeps, and the one in front: the address says which. Where the bench is
 * split, it is the one in front in the pane that is used, and this device knows what is in front in the others.
 * `isBench`: asked by the bench itself, which a phone still shows while it slides away and the address is another's.
 */
export function useBenchTabs(sessionId: string, asked?: { isBench: true }) {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const { stack, search } = useStackState()
  const page = stack.find(isBench)
  const place = usePlace(sessionId)
  const { node: there, view } = place
  const loaded = useOfSession(sessionId, (view) => view.loaded)
  const { tabs: all, canReopen } = useOfSession(sessionId, (view) => view.state.bench)
  const tabs = useMemo(() => all.filter(isShown), [all])
  const named = page ? new URLSearchParams(search).get("tab") : null
  // A plan closes by itself once it has its answer: that is not a tab the person misses.
  const isOver = named === "plan" && !all.some((tab) => tab.id === named)
  const wanted = isOver || all.some((tab) => tab.id === named && !isShown(tab)) ? null : named

  const kept = useSplit(sessionId)
  // A phone has no room for two panes. It leaves them as they are, for when the window is wide again.
  const panesKept = phone ? undefined : kept
  // In one piece and not named by the address, the tab that was in front last is what is seen, and what a split keeps.
  const inFront = wanted ?? (panesKept ? undefined : lastFrontOf(sessionId))
  const now = useMemo(() => arrange(panesKept, idsOf(tabs), inFront, blanksOf(tabs)), [panesKept, tabs, inFront])
  const { layout, used, below } = now
  const isInParts = below !== undefined || shownPanes(now).length > 1
  const keeps = Boolean(page) && loaded && !phone
  useEffect(() => {
    if (keeps) keepSplit(sessionId, now)
  }, [keeps, sessionId, now])

  const byId = (id: string | null | undefined) => tabs.find((tab) => tab.id === id)
  // The address has left the bench while its page still goes: it shows what it did, and not for a moment a blank page.
  const isLeaving = !page && asked?.isBench
  const front: BenchTab | undefined =
    !page && !isLeaving
      ? undefined
      : wanted !== null
        ? byId(wanted)
        : isInParts
          ? byId(shownPanes(now).find(({ id }) => id === used)?.front)
          : (byId(lastFrontOf(sessionId)) ?? byId(recentOf(sessionId).find((id) => byId(id))) ?? tabs[0])
  const frontId = front?.id
  useEffect(() => {
    if (frontId === undefined) return
    keepFront(sessionId, frontId)
    keepRecent(sessionId, frontId)
  }, [sessionId, frontId])

  /** Without a tab it is a blank page. */
  const select = (tab: string | undefined) =>
    navigator.to(
      sessionPages.bench,
      { sessionId },
      { ...(tab !== undefined && { search: { tab } }), replace: navigator.getState().stack.some(isBench) },
    )
  const bring = useBringTab(sessionId)
  const put = (next: Arrangement, id: string) => {
    keepSplit(sessionId, next)
    there.keepTab(sessionId, id)
    select(id)
  }
  const { open, opening } = useOpeningTab(sessionId)
  // As in `useOpeningTab`.
  const reopening = useMutation({
    ...nodeMutation("bench/reopen", there),
    onMutate: bring,
    onSuccess: (id, _params, bring) => bring(id),
  })
  /** Splits off the only tab of a pane: a blank one stays there. */
  const splitting = useMutation({
    mutationFn: () => there.request("bench/open", { sessionId, kind: "blank" }),
    onMutate:
      ({ id, side, beside }: { id: string; side: Side; beside: number }) =>
      (blank: string) =>
        put(splitOff(now, id, beside, side, blank), id),
    onSuccess: (blank, _params, split) => split(blank),
  })
  /** Another tab comes to the front, where one of these was. */
  const goOnWithout = (ids: string[]) => {
    const recent = recentOf(sessionId)
    let next = nextTab(idsOf(tabs), front?.id, ids, recent)
    if (isInParts) {
      const closing = afterClosing(now, ids, recent)
      keepSplit(sessionId, closing)
      const left = idsOf(tabs).filter((id) => !ids.includes(id))
      const after = arrange(closing, left, undefined)
      next = shownPanes(after).find(({ id }) => id === after.used)?.front
    }
    if (page && (next === undefined || next !== front?.id)) select(next)
  }
  const drop = (ids: string[]) => {
    const wasInFront = front && ids.includes(front.id) ? front.id : undefined
    const goBack = (id: string) => () => {
      if (!isInGrid(navigator.getState().overlays)) bring()(id)
    }
    closeTabs(
      [{ place, sessionId, tabs: tabs.filter(({ id }) => ids.includes(id)) }],
      wasInFront === undefined ? undefined : goBack(wasInFront),
    )
  }
  const panes = shownPanes(now).map((pane) => ({
    id: pane.id,
    tabs: pane.tabs.flatMap((id) => byId(id) ?? []),
    front: pane.id === used ? front : byId(pane.front),
  }))
  return {
    tabs,
    /** One, or more where the bench is split: the tabs in each, and the one in front there. */
    panes,
    /** Where they stand. */
    layout,
    used,
    /** The pane under the chat. */
    below,
    canReopen,
    front,
    /** The address names a tab that is not there. */
    gone: wanted !== null && !front && tabs.length > 0,
    /** The person goes there. */
    select: (tab: string | undefined) => {
      if (tab !== undefined) there.keepTab(sessionId, tab)
      select(tab)
    },
    /** Goes to the tab, and opens the bench for it. */
    open,
    opening,
    /** Goes to the blank tab of the pane, or adds one there. */
    addBlank: (pane: number) => {
      const there = panes.find(({ id }) => id === pane)?.tabs.find(({ kind }) => kind === "blank")
      if (there && there.id === front?.id) writeInBlank()
      else if (there) select(there.id)
      else addBlankTo(sessionId, bring())
    },
    reopen: () => reopening.mutate({ sessionId }),
    /** Among the tabs of its pane. */
    move: (id: string, to: number) => {
      if (!connected(there)) return
      const at = placeAmongAll(idsOf(all), paneWith(now, id)?.tabs ?? idsOf(tabs), id, to)
      void there.moveTab(sessionId, id, at).catch(tell)
    },
    /** Gives the tab a pane of its own, on that side of `beside`. The only one there leaves a blank one behind. */
    splitOff: (id: string, side: Side, beside: number) => {
      const pane = paneWith(now, id)
      if (pane?.id !== beside || pane.tabs.length > 1) return put(splitOff(now, id, beside, side), id)
      splitting.mutate({ id, side, beside })
    },
    /** One that was just opened. */
    putBeside: (id: string, beside: Beside, joins?: boolean) => put(putBeside(now, id, beside, joins), id),
    /** To the end of another pane. */
    moveOver: (id: string, to: number) => {
      if (!connected(there)) return
      void there.moveTab(sessionId, id, all.length - 1).catch(tell)
      put(moveOver(now, id, to), id)
    },
    moveBelow: (id: string) => put(moveBelow(now, id), id),
    resizeBelow: (share: number) => below && keepSplit(sessionId, { ...now, below: { ...below, share } }),
    resize: (path: Path, share: number) => keepSplit(sessionId, { ...now, layout: resize(layout, path, share) }),
    close: (ids: string[]) => {
      if (!connected(there)) return
      goOnWithout(ids)
      drop(ids)
    },
    /** The same, and the address stays: the grid is over the bench, and says itself where to go on. */
    closeInGrid: (ids: string[]) => {
      if (connected(there)) drop(ids)
    },
    /** These go to another session, which the caller sees to. */
    letGo: goOnWithout,
    /** To Global, or to another chat. */
    canLeave: (id: string) => view.global !== undefined && all.some((tab) => tab.id === id && canSend(tab)),
    canGoGlobal: (id: string) => {
      const tab = all.find((one) => one.id === id)
      return tab !== undefined && canSend(tab) && globalOf(sessionId, tab) !== undefined
    },
    toGlobal: (id: string) => {
      const tab = all.find((one) => one.id === id)
      const to = tab && globalOf(sessionId, tab)
      if (to === undefined || !connected(there)) return
      const isScreen = tab?.kind === "screen"
      if (!isScreen) goOnWithout([id])
      // Its computer may be away, and then it stays.
      sendTab(sessionId, tab!, to).then(() => isScreen && goOnWithout([id]), tell)
    },
  }
}

const idsOf = (tabs: BenchTab[]) => tabs.map(({ id }) => id)
const blanksOf = (tabs: BenchTab[]) => idsOf(tabs.filter(({ kind }) => kind === "blank"))
