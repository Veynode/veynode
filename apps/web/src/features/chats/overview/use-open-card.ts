import { useMutation } from "@tanstack/react-query"
import type { Params } from "@veynode/protocol"

import { useOpenTabThere } from "../../../shell/server-sign-in"
import { useBringGlobalTab, useGlobalHref } from "../../bench/global-tabs"
import { paramOf } from "../../bench/tab-menu"
import type { App, Tool } from "./pinned"

/** Opens an App or a tool in a tab on the page Tabs. `to`: the address of the one it has there already. */
export function useOpenCard(card: Tool | App) {
  const { place } = card
  const hrefOf = useGlobalHref()
  const bring = useBringGlobalTab()
  const { session, bench } = place.view.global ?? {}
  const { mutate, isPending } = useMutation({
    mutationFn: useOpenTabThere(),
    onMutate: ({ sessionId }) => bring(sessionId),
    onSuccess: (id, _params, bringIt) => bringIt(id),
  })
  const tab = bench?.tabs.findLast((one) =>
    card.kind === "tool"
      ? one.kind === card.tool && !(one.kind === "web" && one.signIn)
      : one.kind === "app" && one.server === card.server && one.title === card.named,
  )
  const isThere = place.view.status === "online"
  return {
    isThere,
    isOpening: isPending,
    to: session && tab && isThere ? hrefOf(paramOf(session.id, tab.id)) : undefined,
    open: () => {
      if (!session || !isThere || isPending) return
      const what = card.kind === "tool" ? card.what : { kind: "entry", server: card.server, tool: card.tool }
      mutate({ sessionId: session.id, ...what } as Params<"bench/open">)
    },
  }
}
