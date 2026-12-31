import { useMode } from "@veynode/navigation/react"
import type { BenchTab } from "@veynode/protocol"
import { Button } from "@veynode/ui"
import { MousePointerClickIcon, PlusIcon } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

import { placeKey } from "../../data/nodes"
import { ChatMark } from "./ChatMark"
import { dropsAt, opensAt } from "./disk/held"
import { useOpenFiles } from "./disk/use-open-files"
import { NotSaved } from "./file/NotSaved"
import { PhoneTitle } from "./grid/PhoneTitle"
import { diskPlaceOf, TabIcon, titleOf } from "./look"
import { TabStrip } from "./TabStrip"
import { keepFile } from "./use-tabs"

/** Files that are let go over the tab of a folder go into that. Held there for a while they open it. */
function dropOf(sessionId: string, tab: BenchTab) {
  const place = tab.kind === "disk" ? diskPlaceOf(sessionId, tab) : undefined
  return tab.kind === "disk" && place ? dropsAt({ on: placeKey(place), path: tab.path }, "row") : undefined
}

/** At the top of a page that has tabs: a strip of them, and on a phone the one in front. `key`: what the strip calls the tab. */
export function TabBar({
  about,
  tabs,
  back,
  corner,
  onNew,
  onUse,
  atWork,
  ...strip
}: {
  /** The chat whose tabs they are, or none. */
  about: string | undefined
  tabs: { key: string; sessionId: string; tab: BenchTab; count?: number | undefined }[]
  /** Before the tabs, on a phone. */
  back: ReactNode
  /** At the end of the tabs, or the room that is kept free there. */
  corner?: ReactNode
  onNew: () => void
  /** What is opened next comes to these tabs, and not to those of another pane. */
  onUse: () => void
  /** The key of the tab with what the agent uses now. */
  atWork?: string | undefined
} & Omit<ComponentProps<typeof TabStrip>, "tabs" | "children">) {
  const phone = useMode() === "stack"
  const openFiles = useOpenFiles(about)
  // Without a tab the page itself is the blank one.
  const add = tabs.length > 0 && (
    <Button variant="ghost" size="icon" className="flex-none" aria-label="New tab" onClick={onNew}>
      <PlusIcon />
    </Button>
  )
  return (
    <header className="flex-none border-b pt-[var(--stack-inset-top,0px)] in-data-keyboard-tight:not-focus-within:hidden">
      <div
        ref={(element) =>
          opensAt(element, (files) => {
            onUse()
            void openFiles(files)
          })
        }
        data-strip={phone ? undefined : (about ?? "")}
        data-title-line=""
        className="flex h-(--title-bar) items-center gap-1 pr-2 pl-[calc(12px+var(--title-start))] max-md:gap-0 max-md:pl-[calc(8px+var(--title-start))]"
      >
        {back}
        {phone ? (
          <PhoneTitle label={strip.label} about={about} tabs={tabs} active={strip.active} onSelect={strip.onSelect}>
            {add}
          </PhoneTitle>
        ) : (
          <TabStrip
            {...strip}
            tabs={tabs.map(({ key, sessionId, tab, count }) => ({
              id: key,
              title: titleOf(sessionId, tab),
              icon: <TabIcon sessionId={sessionId} tab={tab} size={20} />,
              count,
              drop: dropOf(sessionId, tab),
              onKeep: tab.kind === "file" && tab.preview ? () => keepFile(sessionId, tab) : undefined,
              mark:
                key === atWork ? (
                  <span className="grid size-4 flex-none place-items-center" role="img" aria-label="The agent uses it">
                    <MousePointerClickIcon className="size-3.5 text-primary" />
                  </span>
                ) : tab.kind === "file" ? (
                  <NotSaved sessionId={sessionId} path={tab.path} />
                ) : (
                  tab.kind === "chat" && <ChatMark sessionId={sessionId} tab={tab} isFront={key === strip.active} />
                ),
            }))}
          >
            {add}
          </TabStrip>
        )}
        {corner}
      </div>
    </header>
  )
}
