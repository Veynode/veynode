import { useQuery } from "@tanstack/react-query"
import { type BackgroundTask, type BenchTab, TASK_DETAILS_SINCE, TERMINAL_LOOKS_SINCE } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"
import type { ReactNode } from "react"

import type { Place } from "../../data/nodes"
import { LivePicture } from "./chat/LivePicture"
import { canWatch } from "./chat/watched-cards"
import { srcOf } from "./file/FilePicture"
import { type Tab, TabIcon } from "./look"
import { fileQuery, taskDetailQuery, terminalLookQuery } from "./queries"

/** More of a file than its preview has room for. */
const FILE_START = 4000

type TabProps = { sessionId: string; place: Place; tab: BenchTab }
type TaskProps = { sessionId: string; task: BackgroundTask }

const isThere = ({ view }: Place, since: number) => view.status === "online" && view.protocol >= since

/**
 * Whether there is something to see of a tab without opening it. Not of a desktop: looking at one has its computer film
 * the screen and say so.
 */
export function canPreviewTab(place: Place, tab: BenchTab): boolean {
  if (tab.kind === "web") return tab.url !== "" && isThere(place, 0) && canWatch(tab, place.view.protocol)
  if (tab.kind === "terminal") return isThere(place, TERMINAL_LOOKS_SINCE)
  return tab.kind === "file" && isThere(place, 0)
}

/** A server says nothing but where it is, which its row does. */
export const canPreviewTask = (place: Place, { kind }: BackgroundTask): boolean =>
  kind !== "server" && isThere(place, TASK_DETAILS_SINCE)

/** What is in a tab, only to be looked at. All of these are as large as what they are in. */
export function TabPreview({ sessionId, place, tab }: TabProps) {
  if (tab.kind === "web" && canWatch(tab, place.view.protocol))
    return <LivePicture sessionId={sessionId} tab={tab} place={place} isLive onSize={() => {}} />
  if (tab.kind === "terminal") return <TerminalPreview sessionId={sessionId} tab={tab} />
  return tab.kind === "file" ? <FilePreview sessionId={sessionId} tab={tab} /> : null
}

function TerminalPreview({ sessionId, tab }: { sessionId: string; tab: Tab<"terminal"> }) {
  const { data, error } = useQuery(terminalLookQuery(sessionId, tab.id))
  if (data === undefined) return <Waiting error={error} />
  if (data === null) return <Note>Its shell starts when you open it.</Note>
  if (data.fullScreen) return <Note>A full-screen program is running. Open the tab to see it.</Note>
  return data.text ? <Printed text={data.text} /> : <Note>Nothing printed yet.</Note>
}

function FilePreview({ sessionId, tab }: { sessionId: string; tab: Tab<"file"> }) {
  const { data, error } = useQuery(fileQuery(sessionId, tab.path, "copy"))
  if (!data) return <Waiting error={error} />
  if (data.kind === "picture")
    return <img src={srcOf(data)} alt="" className="absolute inset-0 size-full object-contain p-3" />
  if (data.kind === "missing") return <Note>This file is gone.</Note>
  if (data.kind === "text" && data.text) return <Words text={data.text.slice(0, FILE_START)} isCode />
  return (
    <Note>
      <TabIcon sessionId={sessionId} tab={tab} size={40} />
    </Note>
  )
}

/** What a command prints, or what an agent does now and was asked to do. */
export function TaskPreview({ sessionId, task }: TaskProps) {
  const { data, error } = useQuery(taskDetailQuery(sessionId, task.id, undefined, true))
  const agents = task.workflow?.agents.filter(({ state }) => state === "running") ?? []
  if (agents.length > 0)
    return <Words text={agents.map(({ label, says }) => (says ? `${label}\n${says}` : label)).join("\n\n")} />
  if (!data) return <Waiting error={error} />
  const { command, output, now, asked } = data
  if (command !== undefined || output !== undefined)
    return (
      <div className="absolute inset-0 flex flex-col">
        {command && (
          <div className="line-clamp-2 flex-none px-3 pt-2.5 font-mono text-xs leading-relaxed break-all text-popover-foreground">
            {command}
          </div>
        )}
        <div className="relative min-h-0 flex-1">
          {output ? <Printed text={output} /> : <Note>Nothing printed yet.</Note>}
        </div>
      </div>
    )
  const words = [now, asked].filter(Boolean).join("\n\n")
  return words ? <Words text={words} /> : <Note>Nothing to show yet.</Note>
}

/** The end of it is what counts: turned around, it stays there by itself while more comes. */
const Printed = ({ text }: { text: string }) => (
  <div className="absolute inset-0 flex flex-col-reverse overflow-y-auto overscroll-contain">
    <pre className="mb-auto px-3 py-2.5 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
      {text}
    </pre>
  </div>
)

const Words = ({ text, isCode = false }: { text: string; isCode?: boolean }) => (
  <div
    className={`absolute inset-0 overflow-y-auto overscroll-contain px-3 py-2.5 leading-relaxed whitespace-pre-wrap ${
      isCode ? "font-mono text-[11px] break-all" : "text-xs break-words"
    }`}
  >
    {text}
  </div>
)

const Note = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-0 grid place-items-center p-6 text-center text-xs text-muted-foreground">
    {children}
  </div>
)

const Waiting = ({ error }: { error: Error | null }) => <Note>{error ? error.message : <Spinner />}</Note>
