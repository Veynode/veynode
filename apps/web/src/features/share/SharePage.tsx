import { attach, MOST_BYTES, sizeOf } from "@veynode/chat/log"
import type { Session } from "@veynode/protocol"
import { folded, wordsIn } from "@veynode/protocol/search"
import { Action, ActionsRow, type CardPart, partOf, SearchInput, Spinner, Sticker, toast } from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { useEffect, useState } from "react"

import { usePlaces, useSessions } from "../../data/node"
import { forgetShared, readShared, type Shared } from "../../data/shared"
import { NEW_CHAT, unsent } from "../../data/unsent"
import { useAppNavigator } from "../../navigation"
import { NotConnected } from "../../shell/NotConnected"
import { Empty, Page } from "../../shell/Page"
import { folderName } from "../agents/folder-name"
import { SessionIcon } from "../agents/SessionIcon"
import { useSessionLink } from "../agents/session-link"
import { isArchived } from "../agents/use-archive"

type Line = { id: string } & ({ kind: "new" } | { kind: "head" } | { kind: "chat"; session: Session; part: CardPart })

/** Those with all of these words in their title or folder, the last used first. */
function chatsWith(sessions: Session[], words: string[]): Session[] {
  return sessions
    .filter((session) => session.agent !== undefined && !isArchived(session))
    .filter(({ title, cwd, noFolder }) => {
      const about = folded(noFolder ? title : `${title}\n${folderName(cwd)}`)
      return words.every((word) => about.includes(word))
    })
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
}

/** Which chat something is for that another app shared. It goes into its composer: the person sends it from there. */
export function SharePage() {
  /** Null: nothing is there. */
  const [shared, setShared] = useState<Shared | null>()
  const places = usePlaces()
  const sessions = useSessions()
  const [asked, setAsked] = useState("")
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  useEffect(() => {
    readShared().then(
      (found) => setShared(found ?? null),
      () => setShared(null),
    )
  }, [])
  if (shared === undefined)
    return (
      <Page>
        <Spinner className="m-auto" />
      </Page>
    )
  if (shared === null)
    return (
      <Page>
        <Empty title="Nothing is waiting here" detail="Share a picture, a link or a file from another app" main />
      </Page>
    )
  if (!places.some(({ view }) => view.understood))
    return (
      <Page>
        <NotConnected main />
      </Page>
    )

  const choose = (chat: string) => {
    if (!give(chat, shared)) return
    if (chat === NEW_CHAT) navigator.to("/new", {}, { replace: true })
    else navigator.navigate(linkTo(chat), { replace: true })
  }
  const words = wordsIn(asked)
  const chats = chatsWith(sessions, words)
  const lines: Line[] = [
    ...(words.length === 0 ? [{ id: NEW_CHAT, kind: "new" } as const] : []),
    ...(words.length === 0 && chats.length > 0 ? [{ id: "head", kind: "head" } as const] : []),
    ...chats.map((session, i): Line => ({ id: session.id, kind: "chat", session, part: partOf(i, chats.length) })),
  ]
  return (
    <Page>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 pt-4 pb-[calc(2rem+var(--stack-inset-bottom,0px))]">
        <What {...shared} />
        <SearchInput label="Title or folder" value={asked} onChange={(event) => setAsked(event.target.value)} />
        {lines.length === 0 ? (
          <Empty title="No chat matches" />
        ) : (
          <VirtualList
            items={lines}
            samples={samples}
            height={(line, _width, by) => (line.kind === "head" ? by.head : line.kind === "new" ? by.one : by.row)}
          >
            {(line) =>
              line.kind === "new" ? (
                <NewChat onClick={() => choose(NEW_CHAT)} />
              ) : line.kind === "head" ? (
                <Head />
              ) : (
                <ActionsRow part={line.part}>
                  <Action
                    icon={<SessionIcon session={line.session} size={24} />}
                    name={line.session.title}
                    detail={line.session.noFolder ? "No folder" : folderName(line.session.cwd)}
                    end={line.session.status === "running" && <Spinner className="size-4" />}
                    onClick={() => choose(line.id)}
                  />
                </ActionsRow>
              )
            }
          </VirtualList>
        )}
      </div>
    </Page>
  )
}

/** Whether it could go there. The files are read while the person is on their way to that chat. */
function give(chat: string, { text, files }: Shared): boolean {
  // A picture is made smaller first. Anything else may be larger than the memory.
  const bytes = files.reduce((sum, { type, size }) => sum + (type.startsWith("image/") ? 0 : size), 0)
  if (bytes > MOST_BYTES) {
    toast.error("Too much for one message", { sticker: "doc", detail: `It takes up to ${sizeOf(MOST_BYTES)} of files` })
    return false
  }
  if (text) unsent.add(chat, text)
  void giveFiles(chat, files)
  return true
}

async function giveFiles(chat: string, files: File[]) {
  // One by one: a phone has no room for ten photos at once.
  for (const file of files)
    await unsent
      .addComing(chat, file.name, attach(file))
      .catch(() => toast.error("A file could not be read", { sticker: "doc" }))
  await forgetShared()
}

function What({ text, files }: Shared) {
  const [first] = files
  const rest = files.length - 1
  return (
    <div className="flex items-center gap-3 px-1">
      {first && <Look file={first} />}
      <div className="min-w-0">
        {first && (
          <p className="truncate">
            {first.name}
            {rest > 0 && ` and ${rest} more`}
          </p>
        )}
        {text ? (
          <p className={`line-clamp-4 break-words whitespace-pre-wrap ${first ? "text-sm text-muted-foreground" : ""}`}>
            {text}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{sizeOf(files.reduce((sum, { size }) => sum + size, 0))}</p>
        )}
      </div>
    </div>
  )
}

function Look({ file }: { file: File }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file.type.startsWith("image/")) return
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])
  if (!file.type.startsWith("image/")) return <Sticker kind="doc" size={48} className="flex-none" />
  return (
    <div className="h-18 w-13 flex-none overflow-hidden rounded-lg border bg-muted">
      {url && <img src={url} alt="" className="size-full object-cover object-top" />}
    </div>
  )
}

const Head = () => <h2 className="px-3 pt-4 pb-2 text-sm text-muted-foreground">Recent</h2>

const NewChat = ({ onClick }: { onClick: () => void }) => (
  <ActionsRow part="only">
    <Action icon={<Sticker kind="newChat" size="row" />} name="New chat" onClick={onClick} />
  </ActionsRow>
)

const samples = {
  head: heightSample(<Head />),
  one: heightSample(<NewChat onClick={() => {}} />),
  row: heightSample(
    <ActionsRow part="middle">
      <Action icon={<Sticker kind="gear" size="row" />} name="Sample" detail="Sample" onClick={() => {}} />
    </ActionsRow>,
  ),
}
