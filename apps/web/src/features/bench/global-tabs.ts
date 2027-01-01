import { useMutation } from "@tanstack/react-query"
import { type BenchTab, canMove, OWN_APPS } from "@veynode/protocol"
import { atom, useSetAtom } from "jotai"
import { useCallback } from "react"

import { usePlaces } from "../../data/node"
import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { GLOBAL, isGlobal, useAppNavigator } from "../../navigation"
import { APART, isApart } from "../../data/apart"
import { paramOf } from "../../shell/tab-param"
import { recentOf } from "./recent-tabs"
import { takeHere, useIsHere } from "./window-tabs"

/** What the list of chats and the computers need of Global, without what its page does (use-global.ts). */

const KINDS: Record<BenchTab["kind"], true> = {
  blank: true,
  details: true,
  plan: true,
  subagent: true,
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
  far_terminal: true,
  far: true,
}
/** Not a kind that only a newer Veynode, on another computer, has. */
export const isShown = (tab: BenchTab) =>
  Object.hasOwn(KINDS, tab.kind) && (tab.kind !== "own" || OWN_APPS.includes(tab.app))

/** A tab that belongs to no chat. `key`: what the address says of it, and the overlays about it. */
export type GlobalTab = { key: string; sessionId: string; tab: BenchTab }

/** A page with nothing in it yet. Only this device has it, until it becomes something on one of the computers. */
export const BLANK: GlobalTab = { key: "new", sessionId: "", tab: { id: "new", kind: "blank" } }
export const isBlank = (key: string | undefined): boolean => key === BLANK.key
export const blankAtom = atom(false)

/** What the split of this page is kept as, among those of the chats, and which of its tabs were in front last. */
export const WHOLE = isApart ? `global ${APART}` : "global"

export const tabsOf = ({ view: { global } }: Place): GlobalTab[] =>
  global?.bench.tabs
    .filter(canMove)
    .map((tab) => ({ key: paramOf(global.session.id, tab.id), sessionId: global.session.id, tab })) ?? []
/** The tabs of all computers, those of one together, also those that another window shows. */
export const allOf = (places: Place[]) => places.flatMap(tabsOf)

export function useGlobalCount(): number {
  const isHere = useIsHere()
  return allOf(usePlaces()).filter(({ key }) => isHere(key)).length
}

/** The address of a tab, or of the page as it was last. */
export function useGlobalHref(): (key?: string) => string {
  const navigator = useAppNavigator()
  return (key) => navigator.href(GLOBAL, {}, key === undefined ? undefined : { tab: key })
}

/** The address of a window of its own for a tab. */
export function useApartHref(): (key: string) => string {
  const navigator = useAppNavigator()
  return (key) => navigator.href(GLOBAL, {}, { tab: key, [APART]: "1" })
}

/**
 * Goes to a tab there. Called when the tab is asked for: what it gives goes there once the tab is known, but not if the
 * person has gone elsewhere meanwhile. It takes the place of a blank one.
 */
export function useBringGlobalTab() {
  const navigator = useAppNavigator()
  const setBlank = useSetAtom(blankAtom)
  return useCallback(
    (sessionId: string) => {
      const from = navigator.getState().stack.at(-1)?.key
      return (tabId: string) => {
        const { stack, search } = navigator.getState()
        if (stack.at(-1)?.key !== from) return
        const isHere = stack.some(isGlobal)
        if (isHere && isBlank(new URLSearchParams(search).get("tab") ?? recentOf(WHOLE)[0])) setBlank(false)
        const key = paramOf(sessionId, tabId)
        takeHere(key)
        navigator.to(GLOBAL, {}, { search: { tab: key }, replace: isHere })
      }
    },
    [navigator, setBlank],
  )
}

/** The screen of a computer, in its tab there. Undefined until it was heard of. */
export function useScreenTab({ node, view }: Place) {
  const hrefOf = useGlobalHref()
  const bring = useBringGlobalTab()
  const { mutate, isPending } = useMutation({
    ...nodeMutation("bench/open", node),
    onMutate: ({ sessionId }) => bring(sessionId),
    onSuccess: (id, _params, bringIt) => bringIt(id),
  })
  if (!view.global) return undefined
  const { session, bench } = view.global
  const tab = bench.tabs.find(({ kind }) => kind === "desktop")
  return {
    /** Of the tab, when there is one already. */
    href: tab && hrefOf(paramOf(session.id, tab.id)),
    open: () => mutate({ sessionId: session.id, kind: "desktop" }),
    isOpening: isPending,
  }
}
