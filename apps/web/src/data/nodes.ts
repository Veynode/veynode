import { type Computer, distinctNames, OLDEST_PROTOCOL, yoursOf } from "@veynode/protocol"

import { forgetConnections } from "./far/connection-log"
import { type KeptChats, keptChats } from "./kept-chats"
import { onlyTalksOf } from "./kept-talks"
import type { NodeStore } from "./node"
import type { CalmView, NodeView, Reach } from "./node-view"
import { type Row, rowsOf } from "./row-of"
import { unread } from "./unread"
import { unsent } from "./unsent"

/**
 * A computer whose chats the pages show. Its view has nothing of what is told often: until something else is new it is
 * the same one, and who draws it does nothing.
 */
export type Place = {
  /** Undefined: the one this page comes from. */
  id: string | undefined
  /** What the other computers of the account know it by. Undefined: it is in none, or has not said so. */
  device: string | undefined
  /** It uses no other computer. */
  isControlled: boolean
  /** The person sits at it. Never so on a phone, whichever computer the page comes from. */
  isHere: boolean
  /** What it is called: by the person, or else by its system. Of two called the same each has more: `distinctNames`. */
  name: string
  node: NodeStore
  view: CalmView
  /** Without the node of the one this page comes from there is no way to another one's: then it is as far as that. */
  reach: Reach
}

/** With all that it tells, so another one with each word of it. */
export type LivePlace = Place & { view: NodeView }

/** Gone for so long that nobody knows what goes on there now. */
export const isGone = ({ reach }: Pick<Place, "reach">): boolean => reach === "away" || reach === "off"

const REST = {
  speaks: undefined,
  asking: undefined,
  takeover: undefined,
  background: undefined,
  unseen: undefined,
  settingUp: undefined,
}
const rested = new WeakMap<Row[], Row[]>()
/** Its chats without what they were doing. The same ones give the same again. */
function atRest(sessions: Row[]): Row[] {
  const known = rested.get(sessions)
  if (known) return known
  const all = sessions.map((session) =>
    session.status === "idle" && !session.background && !session.takeover && !session.unseen && !session.settingUp
      ? session
      : { ...session, status: "idle" as const, ...REST },
  )
  rested.set(sessions, all)
  return all
}

/** Both lists put the newest first. A tie stays with the earlier computer in the list of places. */
function merge(left: Row[], right: Row[]): Row[] {
  const rows: Row[] = []
  rows.length = left.length + right.length
  let a = 0
  let b = 0
  let at = 0
  while (a < left.length && b < right.length) {
    rows[at++] = left[a]!.createdAt >= right[b]!.createdAt ? left[a++]! : right[b++]!
  }
  while (a < left.length) rows[at++] = left[a++]!
  while (b < right.length) rows[at++] = right[b++]!
  return rows
}

/** Lists from an older browser cache may not yet be in order. */
function newestFirst(rows: Row[]) {
  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1]!.createdAt < rows[i]!.createdAt) return rows.toSorted((a, b) => b.createdAt - a.createdAt)
  }
  return rows
}

function combined(lists: Row[][]): Row[] {
  let level = lists.filter((list) => list.length).map(newestFirst)
  // Merge neighbours in pairs so a long first list isn't copied once per computer.
  while (level.length > 1) {
    const next: Row[][] = []
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!
      const right = level[i + 1]
      next.push(right ? merge(left, right) : left)
    }
    level = next
  }
  return level[0] ?? []
}

/** Whether what is known of it is still shown: it is connected, or was until just now and is tried again. */
export const isHeld = ({ status, reach, understood }: Pick<NodeView, "status" | "reach" | "understood">): boolean =>
  status === "online" || (understood && (reach === "lapse" || reach === "reconnecting"))
/** The same, where another computer is reached through the one this page comes from. */
export const isPlaceHeld = ({ view, reach }: Place): boolean =>
  isHeld({ status: view.status, understood: view.understood, reach })

/** Whether its screen can be shown here: the person is not in front of it, and it has one. */
export const showsDesktop = ({ isHere, view }: Place): boolean => !isHere && view.hasDesktop !== false

/** The person's own browser on that computer, when they chose it to show the pages of the tabs, or this one is in it. */
export const yoursAt = ({ view }: Place, engine = view.config.web.engine): { id: string; name: string } | undefined =>
  view.webEngines ? yoursOf(view.webEngines, { ...view.config.web, engine }) : undefined

/** Which of the two is too old for the other: the page, or Veynode there. Undefined while they understand each other. */
export const tooOld = ({ status, protocol }: CalmView): "page" | "computer" | undefined =>
  status !== "outdated" ? undefined : protocol < OLDEST_PROTOCOL ? "computer" : "page"

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/
const DIGITS = /^\d+$/

/** Compares two semantic versions as SemVer 2.0.0 does: positive when `a` is newer than `b`. */
export function compareVersion(a: string, b: string): number {
  const left = SEMVER.exec(a)
  const right = SEMVER.exec(b)
  if (!left || !right) return 0
  for (let i = 1; i <= 3; i++) {
    const diff = Number(left[i]) - Number(right[i])
    if (diff !== 0) return diff
  }
  const preA = left[4]
  const preB = right[4]
  if (preA === preB) return 0
  if (preA === undefined) return 1
  if (preB === undefined) return -1
  const partsA = preA.split(".")
  const partsB = preB.split(".")
  const len = Math.min(partsA.length, partsB.length)
  for (let i = 0; i < len; i++) {
    const partA = partsA[i]!
    const partB = partsB[i]!
    if (partA === partB) continue
    const numA = DIGITS.test(partA)
    const numB = DIGITS.test(partB)
    if (numA && numB) return Number(partA) - Number(partB)
    if (numA !== numB) return numA ? -1 : 1
    return partA < partB ? -1 : 1
  }
  return partsA.length - partsB.length
}

/**
 * The newer version known for a computer: what it found itself, or else the newest version seen on any connected
 * computer of the account on a compatible release channel. Store installs lag npm and only trust their own check.
 */
export function newerVersion(place: Place, places: readonly Place[] = []): string | undefined {
  const { status, update } = place.view
  if (!update || (status !== "online" && tooOld(place.view) !== "computer")) return undefined
  if (update.next !== undefined) return update.next
  if (update.fromStore) return undefined
  const allowsPre = update.version.includes("-")
  let newest: string | undefined
  for (const other of places) {
    const { status: otherStatus, update: otherUpdate } = other.view
    if (!otherUpdate || (otherStatus !== "online" && otherStatus !== "outdated")) continue
    const candidates = otherStatus === "online" ? [otherUpdate.version, otherUpdate.next] : [otherUpdate.version]
    for (const candidate of candidates) {
      if (candidate === undefined || (!allowsPre && candidate.includes("-"))) continue
      if (compareVersion(candidate, update.version) <= 0) continue
      if (newest === undefined || compareVersion(candidate, newest) > 0) newest = candidate
    }
  }
  return newest
}

/** Whether there is a newer version than its own for this computer. One that is too old may not have looked for it yet. */
export const hasUpdate = (place: Place, places?: readonly Place[]): boolean =>
  tooOld(place.view) === "computer" ||
  (place.view.status === "online" &&
    (place.view.update?.next !== undefined || (places !== undefined && newerVersion(place, places) !== undefined)))

/** In place of an id, of the computer this page comes from. */
export const OWN = "main"

/** Of a computer in the address of a page. */
export const placeKey = ({ id }: Place): string => id ?? OWN

/**
 * Whether a page with this host is open on the computer it comes from. A node listens to its own computer only, so to
 * any other the page is passed on, under another name. To ask 127.0.0.1 would tell less: browsers ask the person first,
 * or refuse, and a node that answers may be another one.
 */
export const isOwnHost = (host: string): boolean => /^(localhost|127(\.\d+){3}|\[::1\])$/.test(host)

type View = {
  /** This one first, then the others it knows. A gateway's page has only these, or none. */
  places: Place[]
  live: LivePlace[]
  /** The chats of all of them, the newest first. */
  sessions: Row[]
}

const isSame = (a: Place, b: Place): boolean => (Object.keys(b) as (keyof Place)[]).every((key) => a[key] === b[key])

type Listener = () => void
type Connect = (computerId: string, kept: KeptChats) => NodeStore

/** This computer's node and those of the computers it knows, each with a connection of its own. */
export class Nodes {
  readonly #own: NodeStore
  readonly #connect: Connect
  readonly #isOpenHere: (() => boolean) | undefined
  readonly #others = new Map<string, { node: NodeStore; leave: () => void; isThere: boolean }>()
  readonly #listeners = new Set<Listener>()
  #started = false
  /** The others as this computer named them last. */
  #known: Computer[] | undefined
  #view: View
  #lists: Row[][] | undefined
  /** For what is still on the page when the last computer goes. */
  readonly #nowhere: Place

  /**
   * `isOpenHere`: whether the page is open on the computer it comes from. It is asked once a page wants to know.
   * Undefined: it comes from none, and `own` is no place but only knows which there are.
   */
  constructor(own: NodeStore, connect: Connect, isOpenHere: (() => boolean) | undefined) {
    this.#own = own
    this.#connect = connect
    this.#isOpenHere = isOpenHere
    this.#view = this.#read()
    this.#nowhere = {
      id: undefined,
      device: undefined,
      isControlled: false,
      isHere: false,
      name: "",
      node: own,
      view: own.calm(),
      reach: own.view().reach,
    }
  }

  /** Connects when the first page wants to know, so never while a page is built. */
  subscribe = (listener: Listener): (() => void) => {
    this.#listeners.add(listener)
    if (!this.#started) {
      this.#started = true
      this.#own.subscribe(() => this.#follow())
      // It may have answered already: the splash asks it before the first page does.
      this.#follow()
    }
    return () => this.#listeners.delete(listener)
  }
  view = (): View => this.#view

  /** Where a session is. Its id is its own on every computer. One that nobody knows is looked for here. */
  of(sessionId: string): Place {
    const { places } = this.#view
    return places.find(({ node }) => node.has(sessionId)) ?? places[0] ?? this.#nowhere
  }

  /** The computer that others know by this id: whose an App beside a chat is. */
  at = (device: string): Place | undefined => this.#view.places.find((one) => one.device === device)

  /** The others are those that this computer's node tells of. */
  #follow(): void {
    const { status, computers } = this.#own.view()
    // Not before it has said which there are, nor while nobody can tell whose they are.
    const isUnknown = computers.length === 0 && unread.is
    if (status === "online" && computers !== this.#known && !isUnknown) {
      this.#known = computers
      const ids = computers.map(({ id }) => id)
      keptChats.only(ids)
      void onlyTalksOf([OWN, ...ids])
      void import("./app-storage").then(
        ({ onlyAppsOf }) => onlyAppsOf([OWN, ...ids]),
        () => {},
      )
      // Whoever uses this browser next has nothing to do with what was written to computers that are gone.
      if (ids.length === 0 && !this.#isOpenHere) unsent.clear()
    }
    for (const [id, { node, leave }] of this.#others) {
      if (computers.some((one) => one.id === id)) continue
      this.#others.delete(id)
      leave()
      node.end()
      // Also what the end of that one has just said.
      if (computers.length === 0 && !this.#isOpenHere) forgetConnections()
    }
    for (const { id, online } of computers) {
      const isThere = online && status === "online"
      const known = this.#others.get(id)
      if (known) {
        if (isThere !== known.isThere) known.node.expect(isThere)
        known.isThere = isThere
        continue
      }
      const node = this.#connect(id, keptChats.of(id))
      // One that is off is not tried every few seconds: this computer says when it is back.
      node.expect(isThere)
      let last = node.view()
      const leave = node.subscribe(() => {
        const now = node.view()
        const isNew =
          now.sessions !== last.sessions ||
          now.folderIcons !== last.folderIcons ||
          now.config !== last.config ||
          now.system !== last.system ||
          now.form !== last.form ||
          now.macModel !== last.macModel ||
          now.machineHash !== last.machineHash
        if (isNew && now.status === "online") keptChats.keep(id, now, last)
        last = now
        this.#tell()
      })
      this.#others.set(id, { node, isThere, leave })
    }
    this.#tell()
  }

  #tell(): void {
    this.#view = this.#read()
    for (const listener of this.#listeners) listener()
  }

  #read(): View {
    const own = this.#own.view()
    /** `known` is as it was when the two connected. One that is too old does not say what the person calls it. */
    const nameOf = ({ view }: NodeStore, known: string) => {
      const { config, status, name } = view()
      return config.name ?? (status === "online" ? name || known : known || name)
    }
    const all = [
      ...(this.#isOpenHere
        ? [{ id: undefined, device: own.here, name: nameOf(this.#own, own.name), node: this.#own, isControlled: false }]
        : []),
      ...own.computers.flatMap(({ id, name, controlled: isControlled = false }) => {
        const node = this.#others.get(id)?.node
        return node ? [{ id, device: id, name: nameOf(node, name), node, isControlled }] : []
      }),
    ]
    // The nodes give them the same, for the agents.
    const names = distinctNames(all.map(({ device, name }) => ({ id: device, name })))
    const before = this.#view
    /** The same ones as before, in the same list, as long as nothing of them changed. */
    const placesWith = <V extends CalmView>(last: (Place & { view: V })[], viewOf: (node: NodeStore) => V) => {
      const now = all.map((one, i) => {
        const view = viewOf(one.node)
        const isHere = one.id === undefined && (!this.#started || this.#isOpenHere!())
        const reach = own.reach === "there" ? view.reach : own.reach
        const place = { ...one, name: names[i]!, isHere, view, reach }
        const known = last.find(({ node }) => node === one.node)
        return known && isSame(known, place) ? known : place
      })
      return now.length === last.length && now.every((one, i) => one === last[i]) ? last : now
    }
    const live = placesWith(before?.live ?? [], (node) => node.view())
    const places = placesWith(before?.places ?? [], (node) => node.calm())
    const lists = live.map((one) => (isGone(one) ? atRest(rowsOf(one.view)) : rowsOf(one.view)))
    // Other news about a computer leaves its chats, and their order across computers, alone.
    const previous = this.#lists
    if (previous?.length === lists.length && lists.every((list, i) => list === previous[i]))
      return { places, live, sessions: this.#view.sessions }
    this.#lists = lists
    return { places, live, sessions: combined(lists) }
  }
}
