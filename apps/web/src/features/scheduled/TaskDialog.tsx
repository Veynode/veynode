import { useMutation } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { type ScheduledConfig, type ScheduledTask, TASKS_IN_CHATS_SINCE } from "@veynode/protocol"
import {
  Actions,
  Button,
  DatePicker,
  DialogHeader,
  DialogSave,
  DialogTitle,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  TimePicker,
  useBreath,
} from "@veynode/ui"
import { useAtom } from "jotai"
import { type ReactNode, useState } from "react"

import { useOften, usePlaces } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { useAppNavigator } from "../../navigation"
import { Missing } from "../../shell/Missing"
import { taskIn } from "../../shell/scheduled"
import { usePageHere } from "../../shell/use-fit"
import { ComputerPicker } from "../agents/ComputerPicker"
import { FolderPicker } from "../agents/FolderPicker"
import { useUsedFolders } from "../agents/use-used-folders"
import { ChatPicker } from "./ChatPicker"
import { draftFrom, draftsAtom, type Draft, EVERY, EXAMPLES, nameFrom, repeatFrom, soonest } from "./draft"
import { CHANGES } from "./words"

const DAYS = { 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday", 6: "Saturday", 7: "Sunday" }

/** A new task, or how one is set up. */
export const TaskDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const known = taskIn(places, overlay.param)
  const [last, setLast] = useState(known)
  if (known && known.task !== last?.task) setLast(known)
  const able = places.filter(({ view }) => view.scheduled !== undefined && view.agents.length > 0)
  if (overlay.param ? !last : able.length === 0)
    return <Missing>{overlay.param ? "This task is not here" : "No computer with an agent is connected"}</Missing>
  return <Form key={overlay.param ?? ""} able={able} at={last?.place} task={last?.task} close={close} />
}

type FormProps = { able: Place[]; at: Place | undefined; task: ScheduledTask | undefined; close: () => void }

function Form({ able, at, task, close }: FormProps) {
  const navigator = useAppNavigator()
  const pageHere = usePageHere()
  const key = task?.id ?? ""
  const [drafts, setDrafts] = useAtom(draftsAtom)
  const [first] = useState(() => draftFrom(task, Date.now()))
  const draft = drafts[key] ?? first
  // What runs once cannot be set for a time that is over.
  const [min] = useState(() => soonest(Date.now()))
  const set = (change: Partial<Draft>) => setDrafts((all) => ({ ...all, [key]: { ...(all[key] ?? first), ...change } }))
  const place = at ?? able.find((one) => placeKey(one) === draft.on) ?? able[0]!
  const { agents } = place.view
  const sessions = useOften(place, (view) => view.sessions)
  const folders = useUsedFolders(place)
  const recent = sessions.find((one) => one.agent !== undefined)
  // As in the last chat, until the person says otherwise.
  const agent = draft.agent ?? recent?.agent
  const agentId = task || agents.some(({ id }) => id === agent) ? agent : agents[0]?.id
  const cwd = draft.cwd === undefined ? (recent?.noFolder ? undefined : recent?.cwd) : (draft.cwd ?? undefined)
  const chats =
    place.view.protocol < TASKS_IN_CHATS_SINCE
      ? []
      : sessions.filter((one) => one.agent !== undefined && one.archivedAt === undefined)
  // Also one that was put away since. One that was deleted is not chosen any more.
  const chat = draft.chat === undefined ? undefined : sessions.find(({ id }) => id === draft.chat)
  const save = useMutation({
    ...nodeMutation("scheduled/set", place.node),
    onSuccess: (id) => {
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== key)))
      close()
      if (!task) navigator.to(pageHere("/scheduled/$taskId"), { taskId: id })
    },
  })
  const isReady = draft.text.trim() !== "" && agentId !== undefined
  const button = useBreath(isReady)
  const submit = () => {
    // Of a chat they are its own, which its computer knows best.
    const by = chat?.agent ?? agentId
    if (by === undefined) return
    const text = draft.text.trim()
    const config: ScheduledConfig = {
      ...{ text, name: draft.name.trim() || nameFrom(text), agent: by, changes: draft.changes },
      ...{ when: repeatFrom(draft), zone: draft.zone },
      ...(chat ? { chat: chat.id } : cwd !== undefined && { cwd }),
    }
    save.mutate({ ...(task && { id: task.id }), task: config })
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{task ? "Change the task" : "New task"}</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-2.5">
        {task && (
          <Input
            aria-label="Name"
            enterKeyHint="done"
            maxLength={100}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        )}
        <Textarea
          rows={3}
          className="max-h-60"
          aria-label="What to do"
          placeholder="What should be done?"
          maxLength={20_000}
          value={draft.text}
          onChange={(e) => set({ text: e.target.value })}
        />
        {!task && draft.text === "" && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((one) => (
              <Button key={one.name} size="sm" variant="secondary" onClick={() => set(one)}>
                {one.name}
              </Button>
            ))}
          </div>
        )}
      </div>
      <Actions>
        <Choice name="Repeat" of={EVERY} value={draft.every} onChange={(every) => set({ every })} />
        {draft.every === "weekly" && (
          <Choice
            name="Day"
            of={DAYS}
            value={draft.day}
            onChange={(day) => set({ day: Number(day) as Draft["day"] })}
          />
        )}
        {draft.every === "once" && (
          <Part name="Date">
            <DatePicker label="Date" value={draft.at} min={min} onChange={(at) => set({ at })} />
          </Part>
        )}
        {draft.every !== "hourly" && (
          <Part name="Time">
            <TimePicker
              label="Time"
              value={draft.at}
              {...(draft.every === "once" && { min })}
              onChange={(at) => set({ at })}
            />
          </Part>
        )}
      </Actions>
      <Actions>
        {!task && able.length > 1 && (
          <Part name="Computer">
            <ComputerPicker
              places={able}
              value={place}
              // The folder there is another one.
              onChange={(id) =>
                set({ on: id ?? placeKey(able[0]!), cwd: undefined, agent: undefined, chat: undefined })
              }
            />
          </Part>
        )}
        {/* Its button has room around it that a select has not. */}
        {(chats.length > 0 || chat) && (
          <Part name="Chat" className="-mr-3">
            <ChatPicker chats={chats} value={chat} onChange={(id) => set({ chat: id })} />
          </Part>
        )}
        {!chat && (
          <>
            <Part name="Folder" className="-mr-3">
              <FolderPicker
                place={place}
                value={cwd}
                recent={folders.slice(0, 5)}
                onChange={(path) => set({ cwd: path ?? null })}
              />
            </Part>
            <Choice
              name="Agent"
              of={Object.fromEntries(agents.map(({ id, name }) => [id, name]))}
              value={agentId ?? ""}
              onChange={(id) => set({ agent: id })}
            />
            <Choice name="Changes" of={CHANGES} value={draft.changes} onChange={(changes) => set({ changes })} />
          </>
        )}
      </Actions>
      <div className="flex flex-col gap-2">
        <DialogSave ref={button} busy={save.isPending} disabled={!isReady} onClick={submit}>
          {task ? "Save" : "Schedule"}
        </DialogSave>
        <p className="text-center text-xs text-muted-foreground">
          {chat && "Sent as if you wrote it then, after what the chat is doing. "}
          If the computer is asleep or off then, it runs once it is back.
        </p>
      </div>
    </>
  )
}

function Part({ name, className = "", children }: { name: string; className?: string; children: ReactNode }) {
  return (
    <div role="listitem">
      <Item size="sm">
        <ItemContent className="flex-none">
          <ItemTitle>{name}</ItemTitle>
        </ItemContent>
        <ItemActions className={`ml-auto min-w-0 ${className}`}>{children}</ItemActions>
      </Item>
    </div>
  )
}

function Choice<Id extends string | number>(props: {
  name: string
  of: Record<Id, string>
  value: Id
  onChange: (to: Id) => void
}) {
  const { name, of, value, onChange } = props
  const items = Object.entries<string>(of)
  return (
    <Part name={name}>
      <Select value={String(value)} onValueChange={(to) => to !== null && onChange(to as Id)}>
        <SelectTrigger aria-label={name}>
          <SelectValue>{of[value]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {items.map(([id, label]) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Part>
  )
}
