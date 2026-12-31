import { useMutation, useMutationState } from "@tanstack/react-query"
import type { FileContent } from "@veynode/protocol"
import { Button, IconSwap, Picker, Spinner, useIsMobile } from "@veynode/ui"
import { AppWindowIcon, CodeXmlIcon } from "lucide-react"

import { usePlace } from "../../../data/node"
import { useAppNavigator } from "../../../navigation"
import { SessionAppIcon } from "../../../shell/AppIcon"
import { useOpenTabThere } from "../../../shell/server-sign-in"
import { useEditors } from "../editors"
import { type AppOffer, appsForFile } from "../offered-apps"
import { useBringTab } from "../use-tabs"
import { savedAs } from "./saved-as"

type Opened = { sessionId: string; path: string; file: FileContent }
type OpenWithProps = Opened & {
  /** With its words, also on a phone: the file cannot be shown here. */
  isMain?: boolean
}

/** The Apps that say they show a file of this kind, and the editors of that computer. */
export function useWaysToOpen({ sessionId, path, file }: Opened) {
  const place = usePlace(sessionId)
  const { view } = place
  const { editors, on, openIn: openInEditor } = useEditors(place)
  const navigator = useAppNavigator()
  const bring = useBringTab(sessionId)
  const mutationKey = ["file-open", sessionId, path]
  // Its program may have to start first. Also after the person was in another tab.
  const isOpening = useMutationState({ filters: { mutationKey, status: "pending" } }).length > 0
  const { mutate } = useMutation({
    mutationFn: useOpenTabThere(),
    mutationKey,
    onMutate: () => {
      const front = () => new URLSearchParams(navigator.getState().search).get("tab")
      const [from, go] = [front(), bring()]
      // Who has gone on to another tab stays there.
      return (tab: string) => front() === from && go(tab)
    },
    onSuccess: (tab, _params, go) => go(tab),
  })
  const phone = useIsMobile()
  const bytes = savedAs(file)?.bytes
  const apps = bytes === undefined ? [] : appsForFile(view.servers, path, bytes)
  const openIn = ({ kind, server, tool }: AppOffer) => mutate({ sessionId, kind, server, tool, file: path })
  // Two servers may call theirs the same: then what the person calls the servers.
  const nameOf = ({ title, server }: AppOffer) =>
    apps.filter((one) => one.title === title).length > 1 ? server : title
  const size = phone ? "row" : 16
  const ways = [
    ...apps.map((app) => ({
      id: JSON.stringify([app.server, app.tool]),
      name: nameOf(app),
      icon: <SessionAppIcon sessionId={sessionId} server={app.server} size={size} />,
      open: () => openIn(app),
    })),
    ...editors.map(({ id, name }) => ({
      id,
      name: name + on,
      icon: <CodeXmlIcon />,
      open: () => openInEditor(id, path),
    })),
  ]
  return { ways, isOpening }
}

/** Opens a file in one of them. Nothing where there is none. */
export function OpenWith({ isMain = false, ...file }: OpenWithProps) {
  const phone = useIsMobile()
  const { ways, isOpening } = useWaysToOpen(file)
  const [first] = ways
  if (!first) return null
  const hasWords = isMain || !phone
  const look = {
    variant: isMain ? "outline" : "ghost",
    size: hasWords ? "sm" : "icon-sm",
    disabled: isOpening,
  } as const
  if (ways.length === 1) {
    const label = `Open in ${first.name}`
    return (
      <Button
        {...look}
        className={isMain ? "max-w-72" : "max-w-40"}
        aria-label={label}
        title={label}
        onClick={first.open}
      >
        <IconSwap shown={isOpening ? "busy" : "rest"} icons={{ rest: first.icon, busy: <Spinner /> }} />
        {hasWords && <span className="truncate">{isMain ? label : first.name}</span>}
      </Button>
    )
  }
  return (
    <Picker
      title="Open with"
      align="end"
      className="w-56"
      button={<Button {...look} aria-label="Open with" title="Open with" />}
      choices={ways}
      value={undefined}
      onChoose={(id) => ways.find((one) => one.id === id)?.open()}
    >
      <IconSwap shown={isOpening ? "busy" : "rest"} icons={{ rest: <AppWindowIcon />, busy: <Spinner /> }} />
      {hasWords && "Open with"}
    </Picker>
  )
}
