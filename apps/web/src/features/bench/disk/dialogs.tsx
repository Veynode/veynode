import { keepPreviousData, useMutation, useQueries, useQuery } from "@tanstack/react-query"
import { type OverlayComponent, useMode } from "@veynode/navigation/react"
import type { SameName, Session } from "@veynode/protocol"
import { aboutChat, folded, wordsIn } from "@veynode/protocol/search"
import {
  Action,
  Actions,
  ActionsRow,
  Button,
  type CardPart,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  fileSticker,
  partOf,
  SearchInput,
  Sticker,
  whenOf,
} from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { getDefaultStore } from "jotai"
import { Fragment, memo, type ReactNode, useMemo, useState } from "react"

import { nodes, useAnySession, usePlaces, useSessions } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { nodeMutation } from "../../../data/queries"
import { AgentIcon } from "../../../shell/AgentIcon"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { RenameForm } from "../../../shell/RenameForm"
import { useFocusesUnasked } from "../../../shell/keys-free"
import { tell } from "../../../shell/tell"
import { useRowAction, useRowChoice } from "../../../shell/use-row-choice"
import { useSettled } from "../../../shell/use-settled"
import { openListAt } from "../left"
import { homely } from "../../../shell/homely"
import { splitPath } from "../paths"
import { tabIn } from "../tab-menu"
import { useOpenTab } from "../use-tabs"
import { foundQuery } from "../queries"
import { listOf, useChosen } from "./chosen"
import { Looked } from "./Looked"
import { DiskTabContext } from "./OpenPicture"
import { type Folder, useProjects } from "./Places"
import { type FoundFile, byNearness, notesOnFiles, useFoundFiles } from "./found"
import { aboutQuery, diskQuery } from "./queries"
import { useListed } from "./shown"
import { askedAtom, give, newFolder, placeOf, rename, spotName, usePut, whyForChat, whyNot } from "./transfer"
import { childOf, countOf, homeOf, kindOf, nameOf, parentOf, type Spot, thingsOf, topsOf, weightOf } from "./where"
import "./disk.css"

/** What a dialog about a tab with files is about: the tab, and a folder or a file. */
export const diskParam = (tab: string, { on, path }: Spot): string => [tab, on, path].join("|")
export function aboutIn(param = ""): { tab: string; spot: Spot; place: Place | undefined } {
  const [tab = "", on = "", ...path] = param.split("|")
  return { tab, spot: { on, path: path.join("|") }, place: placeOf(on) }
}

const Title = ({ children }: { children: string }) => (
  <DialogHeader>
    <DialogTitle className="truncate">{children}</DialogTitle>
  </DialogHeader>
)
const Away = () => <Title>This computer is not connected</Title>

export const DiskFolderDialog: OverlayComponent = ({ overlay, close }) => {
  usePlaces()
  const { spot, place } = aboutIn(overlay.param)
  const [, choose] = useChosen(aboutIn(overlay.param).tab, `${spot.on} ${spot.path}`)
  const making = useMutation({
    mutationFn: (name: string) => newFolder(place!, spot.path, name),
    onSuccess: (_made, name) => {
      choose({ names: [name], last: name, from: name, isSought: true })
      close()
    },
  })
  if (!place) return <Away />
  return (
    <>
      <Title>{`New folder in ${nameOf(spot.path)}`}</Title>
      <RenameForm
        label="Name"
        name=""
        maxLength={255}
        action="Create"
        busy={making.isPending}
        error={making.error}
        onRename={(name) => making.mutate(name)}
        onSame={close}
      />
    </>
  )
}

export const DiskRenameDialog: OverlayComponent = ({ overlay, close }) => {
  usePlaces()
  const { tab, spot, place } = aboutIn(overlay.param)
  const [, choose] = useChosen(tab, `${spot.on} ${parentOf(spot.path)}`)
  const renaming = useMutation({
    mutationFn: (to: string) =>
      rename(place!, spot.path, to, (path) => {
        const name = nameOf(path)
        choose({ names: [name], last: name, from: name, isSought: true })
      }),
    onSuccess: close,
  })
  if (!place) return <Away />
  return (
    <>
      <Title>{`Rename ${nameOf(spot.path)}`}</Title>
      <RenameForm
        label="Name"
        name={nameOf(spot.path)}
        maxLength={255}
        selects={nameOf(spot.path).lastIndexOf(".")}
        busy={renaming.isPending}
        error={renaming.error}
        onRename={(name) => renaming.mutate(name)}
        onSame={close}
      />
    </>
  )
}

/** To a folder by its path, or to the one a file is in, on the computer the tab shows. */
export const DiskGoDialog: OverlayComponent = ({ overlay, close }) => {
  usePlaces()
  const { tab, spot, place } = aboutIn(overlay.param)
  const { sessionId, tabId } = tabIn(tab)
  const own = nodes.of(sessionId)
  const [, choose] = useChosen(tab, "")
  const going = useMutation({
    mutationFn: async (written: string) => {
      const { node } = place!
      const home = homeOf(place!) ?? spot.path
      const plain = written.replaceAll("\\", "/").replace(/^~(?=\/|$)/, home)
      const about = await node.request("disk/about", {
        path: /^(\/|[a-z]:\/)/i.test(plain) ? plain : childOf(spot.path, plain),
      })
      const folder = about.folder ? about.path : (parentOf(about.path) ?? about.path)
      const name = nameOf(about.path)
      if (!about.folder) choose({ names: [name], last: name, from: name, isSought: true }, `${spot.on} ${folder}`)
      await own.node.request("bench/go", {
        sessionId,
        tabId,
        path: folder,
        ...(place !== own && { of: place!.device }),
      })
    },
    onSuccess: close,
  })
  if (!place) return <Away />
  return (
    <>
      <Title>{`Go to a folder on ${place.name}`}</Title>
      <RenameForm
        label="Path"
        name=""
        maxLength={4096}
        action="Go"
        busy={going.isPending}
        error={going.error}
        onRename={(path) => going.mutate(path)}
        onSame={close}
      />
    </>
  )
}

/** Something has the name already: what the person wants then. */
export const SameNamesDialog: OverlayComponent = ({ close }) => {
  const [asked] = useState(() => getDefaultStore().get(askedAtom))
  const put = usePut()
  // After a reload nobody holds the files any more.
  if (!asked) return <Title>Nothing was copied. Drag the files once more</Title>
  const { held, to, names } = asked
  const answer = (same: SameName) => {
    close()
    void put(held, to, same)
  }
  const [first = ""] = names
  return (
    <>
      <Title>{names.length === 1 ? `${first} is already there` : `${names.length} of these are already there`}</Title>
      <p className="text-sm text-muted-foreground">In {spotName(to)}. What is replaced goes to the Trash there.</p>
      <div className="flex flex-col gap-2">
        <Button size="lg" onClick={() => answer("both")}>
          Keep both
        </Button>
        <Button size="lg" variant="outline" onClick={() => answer("replace")}>
          Replace
        </Button>
        {held.paths.length > names.length && (
          <Button size="lg" variant="outline" onClick={() => answer("skip")}>
            Skip {names.length === 1 ? "it" : "them"}
          </Button>
        )}
        <Button size="lg" variant="ghost" onClick={close}>
          Cancel
        </Button>
      </div>
    </>
  )
}

const MOST_CHATS = 8
/** From so many places on it can be searched. Of what is found there are only so many. */
const MANY = 8
const MOST_FOUND = 40

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <GroupHead>{title}</GroupHead>
      <Actions>{children}</Actions>
    </section>
  )
}

/** What is chosen in a tab goes to another computer, folder or chat, without being dragged. */
export const DiskSendDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const sessions = useSessions()
  const { tab, spot, place } = aboutIn(overlay.param)
  return place ? (
    <SendTo tab={tab} spot={spot} place={place} places={places} sessions={sessions} close={close} />
  ) : (
    <Away />
  )
}

function SendTo({
  tab,
  spot,
  place,
  places,
  sessions,
  close,
}: {
  tab: string
  spot: Spot
  place: Place
  places: readonly Place[]
  sessions: readonly Session[]
  close: () => void
}) {
  const recent = useProjects()
  const everyProject = useProjects(Number.POSITIVE_INFINITY)
  const focuses = useFocusesUnasked()
  const [text, setText] = useState("")
  const [{ names }, choose] = useChosen(tab, `${spot.on} ${spot.path}`)
  const { entries } = useListed(place, spot.path, tab)
  const put = usePut()
  if (names.length === 0) return <Title>Nothing is chosen</Title>
  const tops = topsOf(names)
  const paths = tops.map((name) => childOf(spot.path, name))
  // What is sent stays here, also where a drag to the same folder would move it.
  const held = { from: spot.on, paths, copies: true as const }
  const allFiles = tops.every((name) => {
    const entry = entries.find((one) => one.name === name)
    return entry !== undefined && !entry.folder
  })
  const done = (go: () => void) => () => {
    close()
    choose({ names: [] })
    go()
  }
  const to = (there: Place, path: string) => done(() => void put(held, { on: placeKey(there), path }))
  const takes = (there: Place) => whyNot(place, there) === undefined
  const { sessionId } = tabIn(tab)
  const words = wordsIn(text)
  const isFound = (about: string) => words.every((word) => about.includes(word))
  // A chat takes files only.
  const allChats = allFiles
    ? sessions
        .filter(({ id, agent }) => agent !== undefined && whyForChat(place, nodes.of(id)) === undefined)
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
    : []
  const own = allChats.find((chat) => chat.id === sessionId && isFound(folded(`This chat ${chat.title}`)))
  const foundChats = allChats.filter(
    (chat) => chat.id !== sessionId && isFound(aboutChat(chat, nodes.of(chat.id).name)),
  )
  const canTake = (one: Folder) => takes(one.place) && !(one.place === place && one.path === spot.path)
  const allFolders = everyProject.filter(canTake)
  const foundFolders =
    words.length === 0
      ? recent.filter(canTake)
      : allFolders.filter((one) => isFound(folded(`${one.path} ${one.place.name}`)))
  const chats = foundChats.slice(0, words.length === 0 ? MOST_CHATS : MOST_FOUND)
  const folders = foundFolders.slice(0, MOST_FOUND)
  const isCut = words.length > 0 && (chats.length < foundChats.length || folders.length < foundFolders.length)
  const computers = places.filter((there) => there !== place && isFound(folded(there.name)))
  const isMany = places.length - 1 + allFolders.length + allChats.length > MANY
  const isEmpty = !own && computers.length + folders.length + chats.length === 0
  const shown = (
    <>
      <Title>{`Send ${thingsOf(paths)} to`}</Title>
      {isMany && (
        <SearchInput
          label="Computer, folder or chat"
          autoFocus={focuses}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      {/* What is found leaves it as high as it was, and begins at the top. */}
      <DialogScroll
        key={words.join(" ")}
        {...(isMany && { "data-tall": "" })}
        className={`flex flex-col gap-4 *:flex-none ${isMany ? "in-data-[slot=dialog-body]:flex-1 in-data-[slot=dialog-content]:h-[min(34rem,60dvh)]" : "in-data-[slot=dialog-content]:max-h-[min(34rem,60dvh)]"}`}
      >
        {own && (
          <Actions>
            <Action
              icon={<AgentIcon agent={own.agent} size="row" />}
              name="This chat"
              detail={own.title}
              onClick={done(() => give(held, own.id))}
            />
          </Actions>
        )}
        {computers.length > 0 && (
          <Group title="Computers">
            {computers.map((there) => (
              <Action
                key={placeKey(there)}
                icon={<ComputerIcon place={there} size="row" />}
                name={there.name}
                detail={whyNot(place, there) ?? "Downloads"}
                disabled={!takes(there)}
                onClick={to(there, "")}
              />
            ))}
          </Group>
        )}
        {folders.length > 0 && (
          <Group title="Folders">
            {folders.map(({ place: there, path }) => (
              <Action
                key={`${placeKey(there)} ${path}`}
                icon={<Sticker kind="folder" size="row" />}
                name={nameOf(path)}
                detail={there.name}
                onClick={to(there, path)}
              />
            ))}
          </Group>
        )}
        {chats.length > 0 && (
          <Group title={own ? "Other chats" : "Chats"}>
            {chats.map(({ id, agent, title }) => (
              <Action
                key={id}
                icon={<AgentIcon agent={agent} size="row" />}
                name={title}
                detail={nodes.of(id).name}
                onClick={done(() => give(held, id))}
              />
            ))}
          </Group>
        )}
        {isCut && <p className="text-center text-sm text-muted-foreground">There are more. Another word finds fewer</p>}
        {isEmpty && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {words.length > 0 ? "Nothing has this name" : "Your other computers, projects and chats will be here"}
          </p>
        )}
      </DialogScroll>
    </>
  )
  // As in the search: beside the title the list has the height.
  return isMany ? <div className="flex min-h-0 flex-col gap-6">{shown}</div> : shown
}

/** Over a card of a dialog. `isLater`: there is another one before it. */
function GroupHead({ isLater = false, children }: { isLater?: boolean; children: ReactNode }) {
  return <h3 className={`pb-2 text-xs text-muted-foreground ${isLater ? "pt-4" : ""}`}>{children}</h3>
}

const foundSample = (part: CardPart) =>
  heightSample(
    <ActionsRow part={part}>
      <Action icon={<Sticker kind="folder" size="row" />} name="Sample" detail="Sample" onClick={() => {}} />
    </ActionsRow>,
  )
/** The ends of the card have some room of their own. */
const foundSamples = {
  head: heightSample(<GroupHead isLater>Sample</GroupHead>),
  firstHead: heightSample(<GroupHead>Sample</GroupHead>),
  only: foundSample("only"),
  first: foundSample("first"),
  middle: foundSample("middle"),
  last: foundSample("last"),
}

function useFoundRows(
  { path: pathHere, on }: Spot,
  own: Place,
  cwd: string | undefined,
  ofChat: string[] | undefined,
  others: FoundFile[],
) {
  return useMemo(() => {
    const prefix = childOf(pathHere, "")
    const { near, far } = byNearness(
      [
        ...(ofChat ?? []).map((name): FoundFile => {
          const path = childOf(cwd!, name)
          return { id: `${placeKey(own)} ${path}`, place: own, path, folder: false }
        }),
        ...others,
      ],
      ({ place, path }) => placeKey(place) === on && path.startsWith(prefix),
    )
    const rowsOf = (files: FoundFile[], head: string, isLater: boolean) =>
      files.map((one, i, { length }) => ({
        ...one,
        part: partOf(i, length),
        ...(i === 0 && { head: isLater ? ("head" as const) : ("firstHead" as const), title: head }),
      }))
    const found = [
      ...rowsOf(near, `In ${nameOf(pathHere) || "/"}`, false),
      ...rowsOf(far, "Elsewhere", near.length > 0),
    ]
    return { found, ids: found.map(({ id }) => id) }
  }, [ofChat, others, own, cwd, pathHere, on])
}

const FoundRow = memo(function FoundRow({
  row,
  chosen,
  point,
  go,
}: {
  row: ReturnType<typeof useFoundRows>["found"][number]
  chosen: boolean
  point: ReturnType<typeof useRowChoice>["point"]
  go: (file: FoundFile) => void
}) {
  return (
    <>
      {row.head && <GroupHead isLater={row.head === "head"}>{row.title}</GroupHead>}
      <ActionsRow part={row.part}>
        <Action
          icon={<Sticker kind={row.folder ? "folder" : fileSticker(nameOf(row.path))} size="row" />}
          name={nameOf(row.path)}
          detail={`${row.place.name} · ${splitPath(homely(row.path))[1] || "/"}`}
          isAt={chosen}
          onPointerMove={point(row.id)}
          onClick={() => go(row)}
        />
      </ActionsRow>
    </>
  )
})

/** Looks for a name in the folder the tab is at, and on all computers at once. What is found is shown in its folder, in the tab this came from. */
export const DiskFindDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const phone = useMode() === "stack"
  const { tab, spot } = aboutIn(overlay.param)
  const [text, setText] = useState("")
  const typed = text.trim()
  const wanted = useSettled(typed)
  const { able, found: others, isLooking: isElsewhere, failed, cut, more } = useFoundFiles(places, wanted)
  const { sessionId, tabId } = tabIn(tab)
  const own = nodes.of(sessionId)
  // The chat's own folder is looked through anew each time, wherever it is, and by the way to a file too.
  const chat = useAnySession(sessionId)
  const isBeside = own.view.global?.session.id !== sessionId
  const inChat = useQuery({
    ...foundQuery(sessionId, wanted),
    enabled: chat !== undefined && isBeside && wanted !== "",
    placeholderData: keepPreviousData,
  })
  const ofChat = wanted === "" ? undefined : inChat.data?.paths
  const isLooking = isElsewhere || inChat.isFetching || wanted !== typed
  const { found, ids } = useFoundRows(spot, own, chat?.cwd, ofChat, others)
  const going = useMutation({ ...nodeMutation("bench/go", own.node), onSuccess: close, onError: tell })
  const [, choose] = useChosen(tab, "")
  const go = useRowAction(({ place, path, folder: isFolder }: FoundFile) => {
    const folder = isFolder ? path : (parentOf(path) ?? path)
    const name = nameOf(path)
    if (!isFolder) {
      choose({ names: [name], last: name, from: name, isSought: true }, `${placeKey(place)} ${folder}`)
      openListAt(listOf(tab, placeKey(place), folder), name)
    }
    going.mutate({ sessionId, tabId, path: folder, ...(place !== own && { of: place.device }) })
  })
  const { field, forget, chosen, point, list } = useRowChoice("Found", ids, (id) => {
    const one = found.find((row) => row.id === id)
    // What was found for the words before is still there for a moment.
    const path = folded(one?.path ?? "")
    if (one && wordsIn(folded(typed)).every((word) => path.includes(word))) go(one)
  })
  return (
    // One box, or the title would take the height that is for the list.
    <div className="flex min-h-0 flex-col gap-6">
      <Title>Search files</Title>
      <SearchInput
        label="Name of a file or folder"
        autoFocus={!phone}
        value={text}
        {...field}
        onChange={(e) => {
          setText(e.target.value)
          forget()
        }}
      />
      {/* What is found for other words starts from the top. */}
      <DialogScroll
        key={wanted}
        data-tall=""
        className="in-data-[slot=dialog-body]:flex-1 in-data-[slot=dialog-content]:h-[min(26rem,50dvh)]"
      >
        {wanted !== "" && found.length > 0 ? (
          <VirtualList
            {...list}
            items={found}
            samples={foundSamples}
            height={(row, _width, by) => by[row.part] + (row.head ? by[row.head] : 0)}
          >
            {(row) => <FoundRow row={row} chosen={row.id === chosen} point={point} go={go} />}
          </VirtualList>
        ) : (
          <p className="pt-8 pb-1 text-center text-sm text-muted-foreground">
            {wanted === ""
              ? `First in ${nameOf(spot.path)}, then in the home folders of ${able.length === 1 ? able[0]!.name : `${able.length} computers`}`
              : isLooking
                ? "Looking"
                : "Nothing has this name"}
          </p>
        )}
        {wanted !== "" && (
          <div role="status" className="flex flex-col gap-1 py-3 text-center text-sm text-muted-foreground">
            {isLooking
              ? found.length > 0 && <p>Looking for more</p>
              : notesOnFiles({ failed, cut, more }).map((note) => <p key={note}>{note}</p>)}
          </div>
        )}
      </DialogScroll>
    </div>
  )
}

/** What is in a file, for a finger: the folder is still there behind it. `param` has the file itself. */
export const DiskLookDialog: OverlayComponent = ({ overlay, close }) => {
  usePlaces()
  const { tab, spot, place } = aboutIn(overlay.param)
  const { sessionId } = tabIn(tab)
  const own = nodes.of(sessionId)
  const open = useOpenTab(place === own ? sessionId : (place?.view.global?.session.id ?? ""))
  const { data } = useQuery({
    ...diskQuery(place ?? own, parentOf(spot.path) ?? "/"),
    ...(!place && { enabled: false }),
  })
  if (!place) return <Away />
  const name = nameOf(spot.path)
  const entry = data?.entries.find((one) => one.name === name)
  if (!entry) return <Title>{data ? "This file is not there any more" : name}</Title>
  return (
    <>
      <Title>{name}</Title>
      <div data-slot="disk-look-sheet">
        <DiskTabContext value={tab}>
          <Looked place={place} path={spot.path} entry={entry} />
        </DiskTabContext>
      </div>
      <Button
        size="lg"
        variant="outline"
        onClick={() => {
          close()
          open({ kind: "file", path: spot.path, chosen: true })
        }}
      >
        Open in a tab
      </Button>
    </>
  )
}

/** What the system knows of a file or a folder. */
export const DiskAboutDialog: OverlayComponent = ({ overlay }) => {
  usePlaces()
  const { spot, place } = aboutIn(overlay.param)
  const { data, error } = useQuery(aboutQuery(place, spot.path))
  if (!place) return <Away />
  const name = nameOf(spot.path)
  const size =
    data &&
    `${data.more ? "More than " : ""}${weightOf(data.bytes)}${data.folder ? `, ${data.items.toLocaleString("en")} ${data.items === 1 ? "file" : "files"}` : ""}`
  const facts: [string, string | undefined][] = [
    ["Kind", data && (data.link !== undefined ? "Link" : kindOf({ name, folder: data.folder }))],
    ["Size", size],
    ...(data?.link !== undefined ? [["Leads to", data.link] as [string, string]] : []),
    ["Where", parentOf(spot.path) ?? "/"],
    ["Computer", place.name],
    ["Created", data && (data.created > 0 ? whenOf(data.created) : "Not known")],
    ["Modified", data && whenOf(data.changed)],
  ]
  return (
    <>
      <Title>{name}</Title>
      {error ? <p className="text-muted-foreground">{error.message}</p> : <About facts={facts} />}
    </>
  )
}

const About = ({ facts }: { facts: [what: string, is: string | undefined][] }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
    {facts.map(([what, is]) => (
      <Fragment key={what}>
        <dt className="text-muted-foreground">{what}</dt>
        <dd className="min-w-0 wrap-anywhere select-text">{is ?? "…"}</dd>
      </Fragment>
    ))}
  </dl>
)

/** The same of all that is chosen in a folder, together. */
export const DiskSeveralDialog: OverlayComponent = ({ overlay }) => {
  usePlaces()
  const { tab, spot, place } = aboutIn(overlay.param)
  return place ? <AboutSeveral tab={tab} spot={spot} place={place} /> : <Away />
}

function AboutSeveral({ tab, spot, place }: { tab: string; spot: Spot; place: Place }) {
  const [{ names }] = useChosen(tab, `${spot.on} ${spot.path}`)
  const { entries } = useListed(place, spot.path, tab)
  const tops = new Set(topsOf(names))
  const chosen = entries.filter(({ name }) => tops.has(name))
  const all = useQueries({ queries: chosen.map(({ name }) => aboutQuery(place, childOf(spot.path, name))) })
  const known = all.flatMap(({ data }) => data ?? [])
  const isKnown = known.length === all.length
  const failed = all.find(({ error }) => error)?.error
  const bytes = known.reduce((sum, one) => sum + one.bytes, 0)
  const size = `${known.some(({ more }) => more) ? "More than " : ""}${weightOf(bytes)}`
  return (
    <>
      <Title>{`${chosen.length} items`}</Title>
      <About
        facts={[
          ["Kind", countOf(chosen)],
          ["Size", failed ? failed.message : isKnown ? size : undefined],
          ["Where", spot.path],
          ["Computer", place.name],
        ]}
      />
    </>
  )
}
