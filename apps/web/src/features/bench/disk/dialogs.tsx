import { useMutation, useQueries, useQuery } from "@tanstack/react-query"
import { type OverlayComponent, useMode } from "@veynode/navigation/react"
import type { SameName, Session } from "@veynode/protocol"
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
import { Fragment, useState } from "react"

import { nodes, useNodes } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { nodeMutation } from "../../../data/queries"
import { AgentIcon } from "../../../shell/AgentIcon"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { RenameForm } from "../../../shell/RenameForm"
import { tell } from "../../../shell/tell"
import { homely, splitPath } from "../paths"
import { tabIn } from "../tab-menu"
import { useOpenTab } from "../use-tabs"
import { useChosen } from "./chosen"
import { Looked } from "./Looked"
import { DiskTabContext } from "./OpenPicture"
import { useProjects } from "./Places"
import { notesOnFiles, useFoundFiles } from "./found"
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
  useNodes()
  const { spot, place } = aboutIn(overlay.param)
  const [, choose] = useChosen(aboutIn(overlay.param).tab, `${spot.on} ${spot.path}`)
  const making = useMutation({
    mutationFn: (name: string) => newFolder(place!, spot.path, name),
    onSuccess: (_made, name) => {
      choose({ names: [name], last: name, from: name })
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
  useNodes()
  const { tab, spot, place } = aboutIn(overlay.param)
  const [, choose] = useChosen(tab, `${spot.on} ${parentOf(spot.path)}`)
  const renaming = useMutation({
    mutationFn: (to: string) =>
      rename(place!, spot.path, to, (path) => {
        const name = nameOf(path)
        choose({ names: [name], last: name, from: name })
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
  useNodes()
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
      if (!about.folder) choose({ names: [name], last: name, from: name }, `${spot.on} ${folder}`)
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
  const { held, to, names, tab } = asked
  const answer = (same: SameName) => {
    close()
    void put(held, to, tab, same)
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

/** What is chosen in a tab goes to another computer, folder or chat, without being dragged. */
export const DiskSendDialog: OverlayComponent = ({ overlay, close }) => {
  const { places, sessions } = useNodes()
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
  const projects = useProjects()
  const [{ names }, choose] = useChosen(tab, `${spot.on} ${spot.path}`)
  const { entries } = useListed(place, spot.path)
  const put = usePut()
  if (names.length === 0) return <Title>Nothing is chosen</Title>
  const tops = topsOf(names)
  const paths = tops.map((name) => childOf(spot.path, name))
  const held = { from: spot.on, paths }
  const allFiles = tops.every((name) => {
    const entry = entries.find((one) => one.name === name)
    return entry !== undefined && !entry.folder
  })
  const done = (go: () => void) => () => {
    close()
    choose({ names: [] })
    go()
  }
  const to = (there: Place, path: string) => done(() => void put(held, { on: placeKey(there), path }, tab))
  const takes = (there: Place) => whyNot(place, there) === undefined
  const chats = allFiles
    ? sessions
        .filter(({ id, agent }) => agent !== undefined && whyForChat(place, nodes.of(id)) === undefined)
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MOST_CHATS)
    : []
  const folders = projects.filter((one) => takes(one.place) && !(one.place === place && one.path === spot.path))
  return (
    <>
      <Title>{`Send ${thingsOf(paths)} to`}</Title>
      <DialogScroll className="flex flex-col gap-4 md:max-h-[min(34rem,60dvh)]">
        {places.length > 1 && (
          <Actions>
            {places
              .filter((there) => there !== place)
              .map((there) => (
                <Action
                  key={placeKey(there)}
                  icon={<ComputerIcon place={there} size="row" />}
                  name={there.name}
                  detail={whyNot(place, there) ?? "Downloads"}
                  disabled={!takes(there)}
                  onClick={to(there, "")}
                />
              ))}
          </Actions>
        )}
        {folders.length > 0 && (
          <Actions>
            {folders.map(({ place: there, path }) => (
              <Action
                key={`${placeKey(there)} ${path}`}
                icon={<Sticker kind="folder" size="row" />}
                name={nameOf(path)}
                detail={there.name}
                onClick={to(there, path)}
              />
            ))}
          </Actions>
        )}
        {chats.length > 0 && (
          <Actions>
            {chats.map(({ id, agent, title }) => (
              <Action
                key={id}
                icon={<AgentIcon agent={agent} size="row" />}
                name={title}
                detail={nodes.of(id).name}
                onClick={done(() => give(held, id, tab))}
              />
            ))}
          </Actions>
        )}
        {places.length === 1 && folders.length + chats.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Your other computers, projects and chats will be here
          </p>
        )}
      </DialogScroll>
    </>
  )
}

const foundSample = (part: CardPart) =>
  heightSample(
    <ActionsRow part={part}>
      <Action icon={<Sticker kind="folder" size="row" />} name="Sample" detail="Sample" onClick={() => {}} />
    </ActionsRow>,
  )
/** The ends of the card have some room of their own. */
const foundSamples = {
  only: foundSample("only"),
  first: foundSample("first"),
  middle: foundSample("middle"),
  last: foundSample("last"),
}

/** Looks for a name on all computers at once. What is found is shown in its folder, in the tab this came from. */
export const DiskFindDialog: OverlayComponent = ({ overlay, close }) => {
  const { places } = useNodes()
  const phone = useMode() === "stack"
  const { tab } = aboutIn(overlay.param)
  const [text, setText] = useState("")
  const wanted = text.trim()
  const { able, found: files, isLooking, failed, cut, more } = useFoundFiles(places, wanted)
  const { sessionId, tabId } = tabIn(tab)
  const own = nodes.of(sessionId)
  const going = useMutation({ ...nodeMutation("bench/go", own.node), onSuccess: close, onError: tell })
  const [, choose] = useChosen(tab, "")
  const found = files.map((one, i, { length }) => ({ ...one, part: partOf(i, length) }))
  const go = (place: Place, path: string, isFolder: boolean) => {
    const folder = isFolder ? path : (parentOf(path) ?? path)
    const name = nameOf(path)
    if (!isFolder) choose({ names: [name], last: name, from: name }, `${placeKey(place)} ${folder}`)
    going.mutate({ sessionId, tabId, path: folder, ...(place !== own && { of: place.device }) })
  }
  return (
    // One box, or the title would take the height that is for the list.
    <div className="flex min-h-0 flex-col gap-6">
      <Title>Search all computers</Title>
      <SearchInput
        label="Name of a file or folder"
        autoFocus={!phone}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {/* What is found for other words starts from the top. */}
      <DialogScroll key={wanted} data-tall="" className="max-md:flex-1 md:h-[min(26rem,50dvh)]">
        {wanted !== "" && found.length > 0 ? (
          <VirtualList items={found} samples={foundSamples} height={({ part }, _width, by) => by[part]}>
            {({ place, path, folder, part }) => (
              <ActionsRow part={part}>
                <Action
                  icon={<Sticker kind={folder ? "folder" : fileSticker(nameOf(path))} size="row" />}
                  name={nameOf(path)}
                  detail={`${place.name} · ${splitPath(homely(path))[1] || "/"}`}
                  onClick={() => go(place, path, folder)}
                />
              </ActionsRow>
            )}
          </VirtualList>
        ) : (
          <p className="pt-8 pb-1 text-center text-sm text-muted-foreground">
            {wanted === ""
              ? `In the home folders of ${able.length === 1 ? able[0]!.name : `${able.length} computers`}`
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
  useNodes()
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
  useNodes()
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
  useNodes()
  const { tab, spot, place } = aboutIn(overlay.param)
  return place ? <AboutSeveral tab={tab} spot={spot} place={place} /> : <Away />
}

function AboutSeveral({ tab, spot, place }: { tab: string; spot: Spot; place: Place }) {
  const [{ names }] = useChosen(tab, `${spot.on} ${spot.path}`)
  const { entries } = useListed(place, spot.path)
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
