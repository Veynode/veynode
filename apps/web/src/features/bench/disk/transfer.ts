import { attachPath } from "@veynode/chat/log"
import {
  BROWSES_SINCE,
  type DiskCopy,
  type InTrash,
  MOST_DRAGGED_PICTURE,
  type Params,
  type SameName,
  type Session,
  type Trashed,
} from "@veynode/protocol"
import { type StickerKind, toast } from "@veynode/ui"
import { atom, getDefaultStore } from "jotai"
import { useCallback } from "react"

import { Disconnected } from "../../../data/link"
import { madeId, nodes, type NodeStore } from "../../../data/node"
import { type Place, placeKey } from "../../../data/nodes"
import { unsent } from "../../../data/unsent"
import { useAppNavigator } from "../../../navigation"
import { connected } from "../../../shell/connected"
import { isMac } from "../../../shell/shortcuts"
import { tell } from "../../../shell/tell"
import { writingInOf } from "../chat/use-editing"
import { carded, dismiss, finish } from "./finished"
import { canBrowse, disksOf, showNow } from "./queries"
import {
  childOf,
  goesTo,
  isInTrash,
  type Held,
  homeOf,
  isCopy,
  nameOf,
  OUTSIDE,
  parentOf,
  PICTURE,
  type Spot,
  thingsOf,
  THUMB,
} from "./where"

/** What this page has begun. How far it is, its computer tells. */
export type Job = { id: string; things: string; to: string }
const store = getDefaultStore()
export const jobsAtom = atom<Job[]>([])

/** Something has the name already, and the person says what is to become of it. */
export type Asked = { held: Held; to: Spot; names: string[] }
/** What the dialog about it is about. Its address says only that there is one. */
export const askedAtom = atom<Asked | undefined>(undefined)

export const placeOf = (key: string): Place | undefined => nodes.view().places.find((one) => placeKey(one) === key)

/** What a folder is called where nothing else says which computer it is on. */
export function spotName({ on, path }: Spot): string {
  const place = placeOf(on)
  const name = place?.name ?? ""
  return path === "" || (place && path === homeOf(place)) ? name : `${nameOf(path)} on ${name}`
}

/** The same where the computer goes without saying, as it is this one. */
export function whereName(spot: Spot): string {
  const place = placeOf(spot.on)
  return place?.isHere && spot.path !== "" && spot.path !== homeOf(place) ? nameOf(spot.path) : spotName(spot)
}

/** Where files are that are held. Undefined: that computer is gone. */
type Source = Place | typeof OUTSIDE
const sourceOf = (key: string): Source | undefined => (key === OUTSIDE ? OUTSIDE : placeOf(key))

/** Why nothing of `from` can come to that computer. Undefined: it can. */
export function whyNot(from: Source, to: Place): string | undefined {
  for (const one of from === OUTSIDE ? [to] : [to, from]) {
    if (one.view.status !== "online") return `${one.name} is not connected`
    if (one.view.protocol < BROWSES_SINCE) return `Update Veynode on ${one.name} first`
  }
  // This page brings them itself.
  if (from === to || from === OUTSIDE) return undefined
  // It knows none of the others, so it cannot ask them for anything.
  if (to.isControlled) return `${to.name} is only controlled, and gets no files from others`
  return from.device === undefined ? `${from.name} is in no account` : undefined
}

/** What would become of them there, for whoever holds them. Undefined: nothing. */
export function saysOf(held: Held, to: Spot): { says: string; can: boolean } | undefined {
  const [from, there] = [sourceOf(held.from), placeOf(to.on)]
  if (!from || !there || !goesTo(held, to)) return undefined
  if (isInTrash(to.path))
    return from === there
      ? { says: "Move to Trash", can: true }
      : { says: `Only what is on ${there.name} goes into its Trash`, can: false }
  const why = whyNot(from, there)
  if (why !== undefined) return { says: why, can: false }
  const copies = isCopy(held, to, disksOf(there))
  // Which computer it is goes without saying where it is their own.
  const where = from === there ? nameIn(to) : spotName(to)
  return { says: `${copies ? "Copy" : "Move"} to ${where}`, can: true }
}
const nameIn = (to: Spot) => (to.path === "" ? "Downloads" : spotName(to).replace(/ on .*$/, ""))

/** More at once were hardly meant to be opened. */
export const MOST_TABS = 10
/** Let go beside the tabs of a chat, or of none, they are opened there and stay where they are. */
export function saysOfStrip(
  { from, paths }: Held,
  folders: string[],
  chat: string | undefined,
): { says: string; can: boolean } | undefined {
  const place = placeOf(from)
  if (!place) return undefined
  if (place.view.status !== "online") return { says: `${place.name} is not connected`, can: false }
  if (paths.length > MOST_TABS) return { says: `Only ${MOST_TABS} open at once`, can: false }
  // Beside a chat are the files of its own computer, but folders of all.
  const there = chat === undefined ? place : nodes.of(chat)
  if (there !== place && folders.length < paths.length)
    return { says: `Files on ${place.name} open in Tabs, not here`, can: false }
  const why = folders.length > 0 ? whyNot(place, there) : undefined
  if (why !== undefined) return { says: why, can: false }
  return { says: paths.length === 1 ? "Open in a new tab" : `Open in ${paths.length} new tabs`, can: true }
}

/** The folder for what comes to a computer without one being named. */
async function inboxOf({ node }: Place): Promise<string> {
  const { home, places } = (await node.request("disk/places", {}))!
  return places.find(({ name }) => name === "Downloads")?.path ?? home
}

/** Once it is over. Undefined: that computer knows nothing of it any more, as after a restart. */
function over(node: NodeStore, id: string): Promise<DiskCopy | undefined> {
  const { promise, resolve } = Promise.withResolvers<DiskCopy | undefined>()
  const look = () => {
    const { status, copies } = node.view()
    if (status !== "online") return
    const copy = copies.find((one) => one.id === id)
    if (copy?.is !== "going" && copy?.is !== "waiting") resolve(copy)
  }
  const leave = node.subscribe(look)
  look()
  return promise.finally(leave)
}

/** `ask`: what `disk/copy` is asked for. True: it has begun. */
async function follow(job: Job, node: NodeStore, begin: () => Promise<boolean>): Promise<DiskCopy | undefined> {
  store.set(jobsAtom, (all) => [...all, job])
  try {
    if (!(await begin())) return undefined
    const copy = await over(node, job.id)
    if (copy?.is === "failed") throw new Error(copy.why ?? "Not all of this came there")
    if (!copy) throw new Error(`Nobody knows there any more how it went. ${job.things} may not have come there`)
    return copy
  } finally {
    store.set(jobsAtom, (all) => all.filter((one) => one !== job))
  }
}

export const stickerOf = (paths: string[]): StickerKind => (paths.length > 1 ? "cards" : "doc")

/** A transfer that has ended: what the card says of it, if it had a line there, and a toast says otherwise. */
type Ended = {
  id: string
  says: string
  detail: string
  sticker: "cards" | "doc" | "archive" | "folder"
  show?: Spot | undefined
  names?: string[] | undefined
}
const sentence = ({ says, detail }: Ended) => (detail === "" ? says : `${says} ${detail}`)

/** It cannot be taken back. */
function ended(one: Ended): void {
  if (carded.has(one.id)) finish(one)
  else toast.done(sentence(one), { sticker: one.sticker })
}

/** Nothing has to be said or done about it before the next: a toast is enough. */
function undoable(one: Ended, undo: () => Promise<unknown>, again: () => Promise<unknown>): void {
  const takes = () => void inTurn(() => takeBack(step)).catch(tell)
  // By the toast or the card, or by the keys, also when it is gone.
  const byKeys = async () => {
    close()
    await undo()
  }
  let close: () => void
  if (carded.has(one.id)) {
    close = () => dismiss(one.id)
    finish({
      ...one,
      undo: () => {
        close()
        takes()
      },
    })
  } else close = toast.undo(sentence(one), takes, () => {}, { sticker: one.sticker })
  const step = canUndo(byKeys, again)
}

/** `again`: does it once more, and says then itself how that is taken back. */
type Step = { undo: () => Promise<unknown>; again: () => Promise<unknown> }
/** What was done to files on any computer, the last at the end, and what of it was taken back. */
let done: Step[] = []
let undone: Step[] = []
let isAgain = false

/** Something was done that can be taken back. */
export function canUndo(undo: Step["undo"], again: Step["again"]): Step {
  const step = { undo, again }
  done.push(step)
  if (!isAgain) undone = []
  return step
}
/** Something was done that cannot, and so nothing before it either. */
export function cannotUndo(): void {
  done = []
  undone = []
}
/** One after the other: a folder that was made goes only once what was moved into it is back. */
let turn: Promise<unknown> = Promise.resolve()
function inTurn(work: () => Promise<void>): Promise<void> {
  const mine = turn.then(work)
  turn = mine.catch(() => {})
  return mine
}
async function takeBack(step: Step): Promise<void> {
  if (!done.includes(step)) throw new Error("This cannot be taken back any more")
  try {
    await step.undo()
  } catch (error) {
    // Without a connection it can be tried once more. Else what was done before it may rest on what is still there.
    if (!(error instanceof Disconnected)) cannotUndo()
    throw error
  }
  done = done.filter((one) => one !== step)
  undone.push(step)
}
export const undoLast = (): void =>
  void inTurn(async () => {
    const step = done.at(-1)
    if (step) await takeBack(step)
  }).catch(tell)
export const redoLast = (): void =>
  void inTurn(async () => {
    const step = undone.at(-1)
    if (!step) return
    isAgain = true
    try {
      await step.again()
      undone = undone.filter((one) => one !== step)
    } catch (error) {
      if (!(error instanceof Disconnected)) undone = []
      throw error
    } finally {
      isAgain = false
    }
  }).catch(tell)

/** Done once more, it does not ask: the person has seen what was there the first time. */
async function putAgain(put: () => Promise<Put>): Promise<void> {
  const { same } = await put()
  if (same.length > 0) throw new Error(`${thingsOf(same)} is there again by now`)
}

/** `shows`: hears where it is, each time that it has got another name. */
export async function rename(place: Place, path: string, name: string, shows: (path: string) => void): Promise<void> {
  const { node } = place
  const made = await node.request("disk/rename", { path, name })
  canUndo(
    async () => {
      await node.request("disk/rename", { path: made, name: nameOf(path) })
      await showNow(place, [path])
      shows(path)
    },
    () => rename(place, path, name, shows),
  )
  shows(made)
  await showNow(place, [made])
}

export async function newFolder(place: Place, path: string, name: string): Promise<void> {
  const { node } = place
  await node.request("folder/create", { path, name })
  const made = [childOf(path, name)]
  const trashId = madeId()
  canUndo(
    async () => {
      await node.request("disk/trash", { id: trashId, paths: made })
      await showNow(place, made)
    },
    () => newFolder(place, path, name),
  )
  await showNow(place, made)
}

/**
 * `same`: what is there by the same name, and then nothing was done. `made`: where they are now. `replaced`: what was
 * there is in the Trash of their computer, by this id.
 */
type Put = { same: string[]; made: string[]; replaced?: Replaced | undefined; id?: string }
type Replaced = InTrash & { id: string }

/** Answers once they are there: to another disk that takes as long as a copy, and the shelf tells how far it is. */
export async function moveTo({ node }: Place, paths: string[], to: Spot, same: SameName | undefined): Promise<Put> {
  const id = madeId()
  let put: Put = { same: [], made: [] }
  const job = { id, things: thingsOf(paths), to: whereName(to) }
  const done = await follow(job, node, async () => {
    const { comes, replaced, ...answer } = await node.request("disk/move", {
      id,
      paths,
      to: to.path,
      ...(same && { same }),
    })
    put = { ...answer, replaced: replaced && { ...replaced, id } }
    return comes === true
  })
  return done ? { id, same: [], made: done.made, replaced: done.replaced && { ...done.replaced, id } } : put
}

async function move(held: Held, place: Place, to: Spot, same: SameName | undefined): Promise<Put> {
  const { node } = place
  const { paths } = held
  const answer = await moveTo(place, paths, to, same)
  const { made, replaced } = answer
  if (made.length === 0) return answer
  await showNow(place, [...paths, ...made])
  // One that was there at once has no id of its own here, and had no line in the card.
  const moved: Ended = {
    id: answer.id ?? "",
    says: `Moved ${thingsOf(made)}`,
    detail: `to ${nameIn(to)}`,
    sticker: made.length > 1 ? "cards" : "doc",
    show: to,
    names: made.map(nameOf),
  }
  const back = parentOf(paths[0]!)
  const goesBack = replaced?.canReturn !== false && back !== undefined && paths.every((path) => parentOf(path) === back)
  if (!goesBack) {
    cannotUndo()
    ended(moved)
  } else
    undoable(
      moved,
      async () => {
        const { made: again } = await moveTo(place, made, { on: to.on, path: back }, "both")
        // One that got another name there has its own again.
        if (same === "both" && again.length === paths.length)
          for (const [i, path] of again.entries())
            if (nameOf(path) !== nameOf(paths[i]!)) await node.request("disk/rename", { path, name: nameOf(paths[i]!) })
        // The person stopped it halfway.
        const isWhole = again.length === made.length
        if (replaced && isWhole) await node.request("disk/put_back", { id: replaced.id })
        await showNow(place, [...paths, ...made])
        if (!isWhole) throw new Error(`${again.length} of ${made.length} are back where they were`)
      },
      () => putAgain(() => move(held, place, to, same)),
    )
  return answer
}

async function copy(held: Held, from: Source, there: Place, to: Spot, same: SameName | undefined): Promise<Put> {
  const { paths } = held
  const id = madeId()
  const { node } = there
  let names: string[] = []
  const things = thingsOf(paths)
  const given = held.bag && node.gives.open(id, held.bag)
  const done = await follow({ id, things, to: whereName(to) }, node, async () => {
    const params = { id, paths, to: { folder: to.path }, ...(same && { same }) }
    const of = from === OUTSIDE ? given?.from : from === there ? undefined : from.device
    names = (await node.request("disk/copy", of === undefined ? params : { ...params, from: of })).same
    return names.length === 0
  }).finally(() => given?.close())
  if (done?.is !== "done" || done.made.length === 0) return { same: names, made: [] }
  await showNow(there, done.made)
  const { made, replaced } = done
  const copied: Ended = {
    id,
    says: `Copied ${thingsOf(made)}`,
    detail: `to ${from === there ? nameIn(to) : whereName(to)}`,
    sticker: made.length > 1 ? "cards" : done.folder ? "folder" : "doc",
    show: to,
    names: made.map(nameOf),
  }
  // The same each time it is tried: a connection may go before the answer.
  const trashId = madeId()
  if (replaced?.canReturn === false) {
    cannotUndo()
    ended(copied)
  } else
    undoable(
      copied,
      async () => {
        await node.request("disk/trash", { id: trashId, paths: made })
        if (replaced) await node.request("disk/put_back", { id })
        await showNow(there, made)
      },
      () => putAgain(() => copy(held, from, there, to, same)),
    )
  return { same: names, made: done.made }
}

async function put(held: Held, to: Spot, same: SameName | undefined, ask: () => void): Promise<string[]> {
  const [from, there] = [sourceOf(held.from), placeOf(to.on)]
  if (!from || !there || !connected(there.node)) return []
  const why = whyNot(from, there)
  if (why !== undefined) throw new Error(why)
  const spot = { on: to.on, path: to.path || (await inboxOf(there)) }
  if (!goesTo(held, spot)) return []
  // Moved in there by hand it could not be put back.
  if (isInTrash(spot.path)) {
    if (from !== there) throw new Error(`Only what is on ${there.name} goes into its Trash`)
    await toTrash(there, held.paths)
    return []
  }
  // Beside the first one it can only have another name.
  const isBeside = from === there && held.paths.every((path) => parentOf(path) === spot.path)
  const { same: names, made } =
    from === there && !isCopy(held, spot, disksOf(there))
      ? await move(held, there, spot, same)
      : await copy(held, from, there, spot, same ?? (isBeside ? "both" : undefined))
  if (names.length === 0) return made
  store.set(askedAtom, { held, to: spot, names })
  ask()
  return []
}

/**
 * Takes files to a folder: on their own disk they move, and to another one or another computer they are copied, if the
 * person has not said otherwise. It answers with where they are then, and with nothing if the person is asked first.
 */
export function usePut() {
  const navigator = useAppNavigator()
  return useCallback(
    (held: Held, to: Spot, same?: SameName): Promise<string[]> =>
      put(held, to, same, () => navigator.openOverlay("same-names")).catch((error: Error) => {
        tell(error)
        return []
      }),
    [navigator],
  )
}

/** What would become of them on the screen of that computer. */
export function saysOfScreen(held: Held, there: Place, drags: boolean): { says: string; can: boolean } | undefined {
  const from = sourceOf(held.from)
  if (!from) return undefined
  const why = whyNot(from, there)
  if (why !== undefined) return { says: why, can: false }
  if (drags) return { says: `Drop on ${there.name}`, can: true }
  return from === there ? undefined : { says: `Copy to Downloads on ${there.name}`, can: true }
}

/** What gets files from another computer, once an app has said where it wants them. */
type Fetch = NonNullable<Params<"desktop/let_go">["copy"]>

/**
 * Files were let go on the screen of a computer. `letGo` does it there, and says whether an app took them. Those of
 * another computer come straight to where that app wants them, such as the folder under the pointer. `instead`: what the
 * person can do with them if nothing takes them.
 */
export async function landOnScreen(
  held: Held,
  there: Place,
  letGo: (copy?: Fetch) => Promise<{ took: boolean; comes: boolean }>,
  instead: () => void,
): Promise<void> {
  const from = sourceOf(held.from)
  if (!from) return
  const { paths } = held
  const things = thingsOf(paths)
  if (from === there) {
    if (!(await letGo()).took) throw new Error(`Nothing takes ${things} there`)
    cannotUndo()
    return showNow(there, paths)
  }
  const id = madeId()
  const given = held.bag && there.node.gives.open(id, held.bag)
  const source = from === OUTSIDE ? given?.from : from.device
  if (source === undefined) return
  let isTaken = false
  const copy = await follow({ id, things, to: there.name }, there.node, async () => {
    const { took, comes } = await letGo({ id, from: source, paths })
    isTaken = took
    return comes
  }).finally(() => given?.close())
  if (!isTaken) {
    const detail = `${there.name} can still have it in Downloads`
    return toast.offer(`Nothing takes ${things} there`, "Copy", instead, {
      sticker: paths.length > 1 ? "cards" : "doc",
      detail,
    })
  }
  if (!copy?.made.length) return
  cannotUndo()
  if (carded.has(id))
    finish({ id, says: `Copied ${thingsOf(copy.made)}`, detail: `to ${there.name}`, sticker: stickerOf(copy.made) })
  await showNow(there, copy.made)
}

const hereNow = (): Place | undefined => nodes.view().places.find(({ isHere }) => isHere)

/** Whether the apps of the computer that this page is open on can have them. */
export function goesOut({ from, paths }: Held): boolean {
  const [source, here] = [placeOf(from), hereNow()]
  return !!source && !!here?.view.dragsOut && whyNot(source, here) === undefined && paths.length <= MOST_OUT
}
const MOST_OUT = 5000

/** They are lifted, and may be dragged out of the window. Without `held`: it looks as if there will be some. */
export function dragSoon(held?: Held): void {
  const here = hereNow()
  if (held ? goesOut(held) : here?.view.dragsOut) void here!.node.request("disk/drag_soon", {}).catch(tell)
  // Asked for now, they are here when the person is at the edge of the window.
  if (held) void picturesOf(held)
}

/** Of so many of what is dragged there is a picture to see. */
const MOST_PICTURED = 5
const pictured = new WeakMap<string[], Promise<(Picture | undefined)[]>>()
export type Picture = { mimeType: string; data: string }

/** The small copies of those that are pictures, one place for each of the first few. */
export function picturesOf({ from, paths }: Held): Promise<(Picture | undefined)[]> {
  let all = pictured.get(paths)
  if (all) return all
  const place = placeOf(from)
  all = Promise.all(
    paths.slice(0, MOST_PICTURED).map(async (path) => {
      if (!place || !canBrowse(place) || !PICTURE.test(path)) return undefined
      const within = { width: THUMB, height: THUMB }
      const look = await place.node.request("disk/look", { path, within }).catch(() => undefined)
      return look?.kind === "picture" && look.data.length <= MOST_DRAGGED_PICTURE ? look : undefined
    }),
  )
  pictured.set(paths, all)
  return all
}
/** So long the drag waits for them: the button may be up soon. */
const PICTURES_MS = 200

/**
 * They are dragged out of the window: the system drags them on, and an app here says itself where it wants those of
 * another computer. False: the button was up before that, and nothing has happened. Else it answers once they are let go.
 */
export async function dragOut({ from, paths }: Held, folders: string[]): Promise<boolean> {
  const [source, here] = [placeOf(from), hereNow()]
  if (!source || !here) return false
  const { node } = here
  if (source === here) {
    const { lifted, took } = await node.request("disk/drag_out", { files: { paths } })
    if (took) {
      cannotUndo()
      await showNow(here, paths)
    }
    return lifted
  }
  const id = madeId()
  // A Mac draws them under the pointer. It has its own of the files that are on it already.
  const late = new Promise<never[]>((resolve) => setTimeout(resolve, PICTURES_MS, []))
  const pictures = isMac() ? await Promise.race([picturesOf({ from, paths }), late]) : []
  const directories = new Set(folders)
  const names = paths.map((path, i) => ({
    name: nameOf(path),
    ...(directories.has(path) && { folder: true as const }),
    ...(pictures[i] && { picture: pictures[i].data }),
  }))
  const copy = { id, from: source.device!, paths }
  let isLifted = false
  const job = { id, things: thingsOf(paths), to: here.name }
  const begin = async () => {
    const { lifted, comes } = await node.request("disk/drag_out", { files: { names }, copy })
    isLifted = lifted
    return comes
  }
  if (!(await begin())) return isLifted
  void follow(job, node, () => Promise.resolve(true))
    .then((done) => {
      if (!done?.made.length) return
      cannotUndo()
      if (carded.has(id))
        finish({ id, says: `Copied ${thingsOf(done.made)}`, detail: `to ${here.name}`, sticker: stickerOf(done.made) })
      return showNow(here, done.made)
    })
    .catch(tell)
  return true
}

/** They are over the window again, which takes them itself there, or have left it once more. */
export const dragBack = (isBack: boolean): void =>
  void hereNow()?.node.request("disk/drag_back", { isBack }).catch(tell)

/** What the person has copied with the keys or the menu, for any folder of any computer. `cuts`: it moves there. */
export const copiedAtom = atom<(Held & { cuts?: true | undefined }) | undefined>(undefined)

/** Why nothing of `from` can go to a chat on `to`. On the same computer only the path is added. */
export const whyForChat = (from: Place, to: Place): string | undefined => (from === to ? undefined : whyNot(from, to))

/** What would become of them over a chat. */
export function saysOfChat(
  held: Held,
  chat: string,
  folders: readonly string[] = [],
): { says: string; can: boolean } | undefined {
  const [from, there] = [placeOf(held.from), nodes.of(chat)]
  const session = sessionIn(there, chat)
  if (!from || !session?.agent) return undefined
  if (folders.length > 0) return { says: "Only files can be added to a chat", can: false }
  const why = whyForChat(from, there)
  if (why !== undefined) return { says: why, can: false }
  const name = there.view.agents.find(({ id }) => id === session.agent)?.name ?? session.agent
  return { says: `Give to ${name}`, can: true }
}
function sessionIn({ node }: Place, chat: string): Session | undefined {
  const { sessions, sides } = node.view()
  return sessions.find(({ id }) => id === chat) ?? sides.find(({ id }) => id === chat)
}

/** They go along with the next words of a chat. From another computer they are copied to its own first. */
export function give({ from: key, paths }: Held, chat: string): void {
  const [from, there] = [placeOf(key), nodes.of(chat)]
  if (!from) return
  const into = writingInOf(chat)
  if (from === there) return unsent.addFiles(into, paths)
  const why = whyNot(from, there)
  if (why !== undefined || from.device === undefined) return tell(new Error(why))
  const { node } = there
  const { device } = from
  const id = madeId()
  const things = thingsOf(paths)
  const coming = follow({ id, things, to: "the chat" }, node, async () => {
    await node.request("disk/copy", { id, from: device, paths, to: { chat } })
    return true
  }).then((copied) => (copied?.made ?? []).map((path) => attachPath(path)))
  unsent.addComing(into, things, coming, { giveUp: () => stopCopy(node, id) }).catch(tell)
}

export const stopCopy = (node: NodeStore, id: string): void => void node.request("disk/stop", { id }).catch(tell)

export async function toTrash(place: Place, paths: string[]): Promise<void> {
  if (!canBrowse(place)) return void connected(place.node)
  const { node } = place
  const id = madeId()
  const { canReturn } = await node.request("disk/trash", { id, paths })
  await showNow(place, paths)
  const says = `${thingsOf(paths)} is in the Trash`.replace(/^(\d+ items) is/, "$1 are")
  const thrown: Ended = { id, says, detail: "", sticker: "archive" }
  if (canReturn)
    return undoable(
      thrown,
      async () => {
        await node.request("disk/put_back", { id })
        await showNow(place, paths)
      },
      () => toTrash(place, paths),
    )
  cannotUndo()
  ended(thrown)
}

/** Each back to where it was, which the system has kept. */
export async function putBack(place: Place, items: Trashed[]): Promise<void> {
  const at = items.map((one) => one.at)
  await place.node.request("disk/restore", { at })
  await showNow(place, [...at, ...items.map(({ from, name }) => childOf(from!, name))])
}
