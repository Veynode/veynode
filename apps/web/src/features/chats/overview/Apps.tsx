import { useMutation } from "@tanstack/react-query"
import { Link } from "@veynode/navigation/react"
import { Spinner } from "@veynode/ui"
import { PlusIcon } from "lucide-react"
import type { ReactNode } from "react"

import { useAppNavigator } from "../../../navigation"
import { AppIcon } from "../../../shell/AppIcon"
import { useOpenTabThere } from "../../../shell/server-sign-in"
import { paramOf } from "../../bench/tab-menu"
import { useBringGlobalTab, useGlobalHref } from "../../bench/global-tabs"
import { keyOf, type Offered } from "./offered"

/** The Apps the person pinned, and `children` after them. Each opens in a tab of Global. */
export function Apps({ apps, children }: { apps: Offered[]; children: ReactNode }) {
  return (
    <ul data-slot="overview-apps" aria-label="Apps">
      {apps.map((app) => (
        <li key={keyOf(app)}>
          <App {...app} />
        </li>
      ))}
      {children}
    </ul>
  )
}

/** After the Apps: which of them are here, and the way to the next computer. */
export function AddApps() {
  const navigator = useAppNavigator()
  return (
    <li>
      <button type="button" aria-label="Add Apps or a computer" onClick={() => navigator.openOverlay("pin-apps")}>
        <div data-part="add">
          <PlusIcon aria-hidden />
        </div>
        <span>Add</span>
      </button>
    </li>
  )
}

/** One that has its tab leads there. */
function App({ place, server, tool, title, detail }: Offered) {
  const hrefOf = useGlobalHref()
  const bring = useBringGlobalTab()
  const { session, bench } = place.view.global ?? {}
  const opening = useMutation({
    mutationFn: useOpenTabThere(),
    onMutate: ({ sessionId }) => bring(sessionId),
    onSuccess: (id, _params, bringIt) => bringIt(id),
  })
  const tab = bench?.tabs.find((one) => one.kind === "app" && one.server === server && one.title === title)
  const inside = (
    <>
      <div data-opening={opening.isPending ? "" : undefined}>
        <AppIcon place={place} server={server} size={52} />
        {opening.isPending && <Spinner />}
      </div>
      <span>{title}</span>
      {detail !== undefined && <span data-part="detail">{detail}</span>}
    </>
  )
  if (session && tab) return <Link to={hrefOf(paramOf(session.id, tab.id))}>{inside}</Link>
  return (
    <button
      type="button"
      onClick={() =>
        session && !opening.isPending && opening.mutate({ sessionId: session.id, kind: "entry", server, tool })
      }
    >
      {inside}
    </button>
  )
}
