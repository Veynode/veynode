import { SettingButton } from "@veynode/chat"
import type { Session } from "@veynode/protocol"
import { folded, wordsIn } from "@veynode/protocol/search"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  DialogTrigger,
  SearchInput,
  Sticker,
} from "@veynode/ui"
import { VirtualList } from "@veynode/virtual-list"
import { ChevronDownIcon } from "lucide-react"
import { useState } from "react"

import { useFocusesUnasked } from "../../shell/keys-free"
import { useRowChoice } from "../../shell/use-row-choice"
import { folderName } from "../agents/folder-name"
import { ChatRow, samples } from "../agents/PastChats"
import { SessionIcon } from "../agents/SessionIcon"

const NEW = "new"
const NEW_CHAT = "New each time"

type ChatPickerProps = {
  /** Those it can go on in. */
  chats: Session[]
  value: Session | undefined
  /** Undefined: a new one each time. */
  onChange: (id: string | undefined) => void
}

/** Where a task runs: each time in a new chat, or in one that is there. */
export function ChatPicker({ chats, value, onChange }: ChatPickerProps) {
  const [open, setOpen] = useState(false)
  const name = value?.title ?? NEW_CHAT
  return (
    <Dialog open={open} onOpenChange={(to) => setOpen(to)}>
      <DialogTrigger render={<SettingButton className="gap-1.5" aria-label={`Chat: ${name}`} />}>
        {value && <SessionIcon session={value} size={20} />}
        <span className="truncate">{name}</span>
        <ChevronDownIcon />
      </DialogTrigger>
      <DialogContent>
        <Choices
          chats={chats}
          onChoose={(id) => {
            onChange(id === NEW ? undefined : id)
            setOpen(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function Choices({ chats, onChoose }: { chats: Session[]; onChoose: (id: string) => void }) {
  const focuses = useFocusesUnasked()
  const [text, setText] = useState("")
  const words = wordsIn(text)
  const found = chats
    .filter(({ title, cwd, noFolder }) => {
      const about = folded(noFolder ? title : `${title}\n${folderName(cwd)}`)
      return words.every((word) => about.includes(word))
    })
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
  const rows: { id: string; session?: Session }[] = [
    ...(words.length === 0 ? [{ id: NEW }] : []),
    ...found.map((session) => ({ id: session.id, session })),
  ]
  const { field, forget, chosen, point, list } = useRowChoice(
    "Chats",
    rows.map(({ id }) => id),
    onChoose,
  )
  return (
    <div className="flex min-h-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle>Run in</DialogTitle>
      </DialogHeader>
      <SearchInput
        label="Title or folder"
        className="z-10"
        autoFocus={focuses}
        value={text}
        {...field}
        onChange={(event) => {
          setText(event.target.value)
          forget()
        }}
      />
      {/* It scrolls away behind the field. Other words start from the top. */}
      <DialogScroll
        key={text}
        data-tall=""
        className="-mt-11 scroll-pt-11 px-3 pt-11 in-data-[slot=dialog-body]:flex-1 in-data-[slot=dialog-content]:h-[min(28.75rem,50dvh+2.75rem)]"
      >
        {rows.length === 0 ? (
          <p className="grid h-full place-items-center text-sm text-muted-foreground">No chat matches</p>
        ) : (
          <VirtualList
            {...list}
            items={rows.map((row) => ({ ...row, chosen: row.id === chosen }))}
            samples={samples}
            height={(_row, _width, by) => by.row}
          >
            {({ id, session, chosen: isChosen }) => (
              <ChatRow
                icon={session ? <SessionIcon session={session} size={20} /> : <Sticker kind="calendar" size={20} />}
                title={session?.title ?? "A new chat each time"}
                detail={session && !session.noFolder ? folderName(session.cwd) : undefined}
                path={session && !session.noFolder ? session.cwd : undefined}
                chosen={isChosen}
                onPointerMove={point(id)}
                onClick={() => onChoose(id)}
              />
            )}
          </VirtualList>
        )}
      </DialogScroll>
    </div>
  )
}
