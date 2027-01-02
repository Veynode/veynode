import { type Around, hadArrived, isSamePrompt } from "@veynode/chat/log"
import {
  type Agent,
  type AgentInfo,
  type Appearance,
  type BenchTab,
  type Method,
  type Notice,
  type Params,
  KEEPS_TABS_SINCE,
  NOT_OPEN,
  PAUSES_SINCE,
  PROMPT_IDS_SINCE,
  RESTORE_FILES_SINCE,
  type PromptContent,
  type Results,
  type Session,
  type SessionState,
  serverOfKey,
  type OwnApp,
} from "@veynode/protocol"
import { useRef, useSyncExternalStore } from "react"

import { AppStore, type Keeping } from "./apps"
import { byFrame } from "./by-frame"
import { DesktopStore } from "./desktop"
import { Gives } from "./gives"
import { HOSTED } from "./hosted"
import { earlyOf } from "./early"
import { Receipts } from "./receipts"
import type { KeptChats } from "./kept-chats"
import { type KeptTalks, talksOf } from "./kept-talks"
import { Disconnected, isHidden, Link, type LinkSocket, type LinkStatus, type NodeEvent, PageSocket } from "./link"
import { judgeKey, openLink } from "./link-key"
import { calmed, type CalmView, type NodeView, nothingYet, sessionIn, told } from "./node-view"
import { isOwnHost, type LivePlace, Nodes, OWN, type Place } from "./nodes"
import type { OpenSessions } from "./open-sessions"
import { Parts } from "./parts"
import { awake, notLoaded, type SessionView } from "./session-view"
import { TerminalStore } from "./terminals"
import { editOf, NEW_CHAT, unsent } from "./unsent"
import { WebStore } from "./web"

/** What can be taken away, and brought back for a moment. */
/** `own`: an App of Veynode's own. */
export type Leaving = "session" | "server" | "agent" | "own"

const LAPSE_MS = 1500
const PATIENCE_MS = 20_000

/** Of one that the node did not start. */
export const ALONE: string[] = []
/**
 * What reads sessions, which is not in the first script: what shows one brings it (use-session.ts). Before that none is
 * open, and there is nothing to tell it.
 */
let Sessions: typeof OpenSessions | undefined
export const readSessionsWith = (reader: typeof OpenSessions) => void (Sessions = reader)

/** How long a prompt waits for a new connection, before the person has its words back. */
const AWAY_MS = 60_000
/** One that is what the connection breaks at would come again and again. */
const MOST_TRIES = 3
/** `randomUUID` is only there over HTTPS. */
export const madeId = () => crypto.getRandomValues(new Uint32Array(4)).join("-")

/** What the person sent on this page, until it is loaded anew. */
const fromHere = new Set<string>()
export const isFromHere = (promptId: string): boolean => fromHere.has(promptId)

/** The same as a UUID, for what the protocol wants one of. */
export function madeUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toHex?.() ?? Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-")
}

type Listener = () => void

/** A session that waits for its first prompt. */
type Draft = { agent: string; cwd: string | undefined; beside: string; id: Promise<string> }

/**
 * A prompt that the person has back because the connection went, and that may have arrived. The same words go again under
 * its id, by which the node knows them. `way`: how it was sent, and for a first one what its chat was to be.
 */
type Lost = { way: string; sessionId: string; id: string; prompt: PromptContent[] }
const FIRST = "first "

/** Everything the page knows of a computer's node, kept up to date by what the node sends. */
export class NodeStore {
  readonly apps: AppStore
  readonly terminals = new TerminalStore(
    (method, params) => this.request(method, params),
    (channel, payload) => this.#link.send(channel, payload),
  )
  readonly desktop = new DesktopStore(
    (method, params) => this.request(method, params),
    (channel, payload) => this.#link.send(channel, payload),
  )
  readonly web = new WebStore(
    (method, params) => this.request(method, params),
    (channel, payload) => this.#link.send(channel, payload),
  )
  /** Hears what `notices/set` asked for on this connection. */
  onNotice: (notice: Notice) => void = () => {}
  /** An agent changes how this page looks, for the person. */
  onAppearance: (appearance: Appearance) => void = () => {}
  /** The files that this page has for it. */
  readonly gives = new Gives(
    (method, params) => this.request(method, params),
    (channel, payload) => this.#link.send(channel, payload),
  )
  readonly parts = new Parts((method, params) => this.request(method, params))
  /** What the node said last, and what the page shows of it: all but what is leaving. */
  #known = nothingYet
  #view = nothingYet
  #calm: CalmView = nothingYet
  /** What the person took away and can still bring back, each with what tells the node. */
  #leaving = new Map<string, () => Promise<void>>()
  /** What the person has changed, and the node has not answered yet. */
  readonly #early = new Set<(view: NodeView) => NodeView>()
  /** What goes on with the next connection. */
  #waiting: (() => void)[] = []
  #isOver = false
  readonly #unqueuing = new Set<string>()
  /** The answers on their way, by question. */
  readonly #answering = new Map<string, { said: string; sent: Promise<null> }>()
  #listeners = new Set<Listener>()
  #opened: OpenSessions | undefined
  #link: Link
  #started = false
  /** Until more is said of a connection that went. */
  #patience: ReturnType<typeof setTimeout> | undefined
  #draft: Draft | undefined
  #lost: Lost[] = []
  #receipts: Receipts | undefined
  #device: string | undefined
  /** What the node called its last `hello`: with that the next one has only what is new in the list of sessions. */
  #toldAs: string | undefined
  /** What the person set for the next session, by agent: it holds when they choose another folder. */
  #chosen = new Map<string, Params<"session/create">["config"]>()

  /**
   * `kept`: its chats as they were when it was last connected, until it says what there is now. `talks`: what was said in
   * some of them. `keeping`: what its Apps keep in this browser.
   */
  constructor(
    connect: (since?: string) => LinkSocket,
    kept?: KeptChats,
    private readonly talks?: KeptTalks,
    keeping?: Keeping,
  ) {
    this.apps = new AppStore(
      (method, params) => this.request(method, params),
      (sessionId) => this.#agentOf(sessionId) !== undefined,
      keeping,
      (since) => this.#known.protocol >= since,
    )
    if (kept) this.#known = this.#view = this.#calm = { ...nothingYet, ...kept }
    this.#link = new Link(() => connect(this.#toldAs), {
      status: () => {
        const before = this.#known.status
        this.#show({ status: this.#link.status })
        this.#follow(before)
        if (this.#link.status === "locked") judgeKey(false)
        if (this.#link.status !== "online") this.#sessions?.offline()
      },
      event: (event) => this.#hear(event),
      channel: (channel, payload) => {
        this.terminals.hear(channel, payload)
        this.desktop.hear(channel, payload)
        this.web.hear(channel, payload)
        this.parts.hear(channel, payload)
      },
    })
  }

  get #sessions(): OpenSessions | undefined {
    return (this.#opened ??=
      Sessions &&
      new Sessions(
        {
          request: (method, params) => this.request(method, params),
          isOnline: () => this.#link.status === "online",
          has: (sessionId) => this.has(sessionId),
          canPause: () => this.#known.protocol >= PAUSES_SINCE,
          onTabs: (sessionId, state) => this.#keepTabs(sessionId, state),
          onPrompts: (sessionId, isHere) => this.#haveArrived(sessionId, isHere),
        },
        this.talks,
      ))
  }

  /** The same, once its code is here. */
  async #reading(): Promise<OpenSessions> {
    if (!Sessions) await import("./use-session")
    return this.#sessions!
  }

  /** Connects when the first page wants to know, so never while a page is built. */
  subscribe = (listener: Listener): (() => void) => {
    this.#start()
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  view = (): NodeView => this.#view
  /** The same one until something is new that is not told often. */
  calm = (): CalmView => this.#calm

  /** Whether the session is on this node, also one that is being taken away, or what the tabs in Global are of. */
  has(sessionId: string): boolean {
    const { sessions, sides, global } = this.#known
    return (
      global?.session.id === sessionId ||
      sessionIn(sessions, sessionId) !== undefined ||
      sessionIn(sides, sessionId) !== undefined
    )
  }

  #agentOf(sessionId: string): string | undefined {
    const { sessions, sides } = this.#known
    return (sessionIn(sessions, sessionId) ?? sessionIn(sides, sessionId))?.agent
  }

  /** Has its computer change to the newest version, or answers with the chats that this would break into. */
  async update(anyway: boolean): Promise<Results["update/now"]> {
    // Up to 0.2.0-beta.17 a computer knows of none before it has looked.
    if (this.#known.update?.next === undefined)
      await this.request("update/check", {}).catch((error: Error) => {
        throw error instanceof Disconnected
          ? error
          : new Error(`That computer could not ask for a newer version: ${error.message}`)
      })
    // Only now it says that it cannot, and how the person does it.
    if (this.#known.update?.byHand) return []
    return await this.request("update/now", { anyway })
  }

  /** Connects now, if it waits to try again. `isAsked`: the person wants it, and sees at once that it is tried. */
  hurry(isAsked = false): void {
    if (!this.#started) return
    if (this.#link.status === "offline") this.#wait(isAsked ? "reconnecting" : "lapse")
    this.#link.hurry(isAsked)
  }

  /** The link has another status. While it tries again and again, that is still the same wait. */
  #follow(before: LinkStatus): void {
    const { status, away } = this.#link
    if (status !== "offline") {
      clearTimeout(this.#patience)
      this.#show({ reach: status === "outdated" || status === "locked" ? "away" : "there" })
      // Of another version it was there all the same, until now: it may only be on its way to a newer one.
    } else if (away || this.#known.reach === "there" || before === "outdated") this.#wait("lapse")
  }

  #wait(reach: "lapse" | "reconnecting"): void {
    clearTimeout(this.#patience)
    if (this.#link.away || this.#isOver) return this.#show({ reach: "off" })
    this.#show({ reach })
    const goOn = () => (reach === "lapse" ? this.#wait("reconnecting") : this.#show({ reach: "away" }))
    this.#patience = setTimeout(goOn, reach === "lapse" ? LAPSE_MS : PATIENCE_MS)
  }

  /** Whether its computer can be reached, as far as anyone knows: without that it is not tried, and with it at once. */
  expect(isThere: boolean): void {
    this.#link.away = !isThere
    if (isThere) this.hurry()
    else if (this.#link.status === "offline") this.#wait("lapse")
  }

  /** Its computer is not known any more: nothing of it goes on. */
  end(): void {
    this.#isOver = true
    this.#link.stop()
    this.#sessions?.end()
    if (this.#known.global) this.#keepBench(this.#known.global.session.id, [])
  }

  /** The session the next first prompt goes to, the same one until then. Its agent is already starting. */
  draft(agent: string, cwd: string | undefined, folders = ALONE): Promise<string> {
    const beside = folders.join("\n")
    if (this.#draft?.agent === agent && this.#draft.cwd === cwd && this.#draft.beside === beside) return this.#draft.id
    const config = this.#chosen.get(agent) ?? {}
    const id = this.request("session/create", { agent, cwd, ...(folders.length > 0 && { folders }), config }).then(
      (session) => session.id,
    )
    const draft = { agent, cwd, beside, id }
    this.#draft = draft
    id.catch(() => {
      if (this.#draft === draft) this.#draft = undefined
    })
    return id
  }

  async configureDraft(
    agent: string,
    cwd: string | undefined,
    configId: string,
    value: string | boolean,
    folders = ALONE,
  ) {
    // In the order they were chosen: what one can be may depend on another.
    const { [configId]: _, ...others } = this.#chosen.get(agent) ?? {}
    this.#chosen.set(agent, { ...others, [configId]: value })
    await this.request("session/configure", { sessionId: await this.draft(agent, cwd, folders), configId, value })
  }

  /** Sends the first prompt. `madeId` has made its `id`. The session is read when this is done, so its page has it from its first moment. */
  async begin(
    agent: string,
    cwd: string | undefined,
    prompt: PromptContent[],
    folders = ALONE,
    as = madeId(),
  ): Promise<string> {
    const way = FIRST + [agent, cwd, ...folders].join("\n")
    const lost = this.#lost.find((one) => one.way === way && isSamePrompt(one.prompt, prompt))
    let sessionId = lost?.sessionId
    let id = lost?.id ?? as
    let recovered = false
    const send = async () => {
      sessionId ??= await this.draft(agent, cwd, folders)
      if (this.#receipts) {
        const tracked = await this.#receipts.prepare(way, prompt, id, sessionId, true)
        recovered ||= tracked.id !== id
        id = tracked.id
        sessionId = tracked.sessionId
      }
      fromHere.add(id)
      await this.request("session/prompt", { sessionId, prompt, id, first: true })
      return sessionId
    }
    const sent = this.#surely(async (again) => {
      try {
        return await send()
      } catch (error) {
        if (!(again || lost || recovered) || error instanceof Disconnected) throw error
        // It never got there, and somebody else has that session by now, or it is gone.
        sessionId = undefined
        return await send()
      }
    }, AWAY_MS)
    // Without a chat it was sent nowhere.
    const begun = await this.#orLost(sent, () => sessionId && { way, sessionId, id, prompt })
    this.#draft = undefined
    this.#chosen.delete(agent)
    // Sent already: without that code the page of the chat reads it.
    await this.#reading().then(
      (all) => all.read(begun),
      () => {},
    )
    return begun
  }

  /**
   * Begins a chat whose project comes from another computer first. Asked for once more it is the same one, by its id. How
   * its agent is set goes along as with `begin`.
   */
  async setUp(what: Omit<Params<"session/set_up">, "config">): Promise<string> {
    const config = this.#chosen.get(what.agent) ?? {}
    const { id } = await this.#surely(() => this.request("session/set_up", { ...what, config }), AWAY_MS)
    this.#draft = undefined
    this.#chosen.delete(what.agent)
    await this.#reading().then(
      (all) => all.read(id),
      () => {},
    )
    return id
  }

  /** What is said in the sessions, for the pages that show them: each of these is explained in `OpenSessions`. */
  subscribeSession(sessionId: string, listener: Listener): () => void {
    this.#start()
    return this.#sessions!.subscribe(sessionId, listener)
  }
  session = (sessionId: string): SessionView => this.#sessions?.view(sessionId) ?? notLoaded
  readAhead(sessionId: string): Promise<void> {
    // Without that code nothing is read ahead: the page of the chat asks for it again.
    return (
      this.#sessions?.readAhead(sessionId) ??
      this.#reading().then(
        (all) => all.readAhead(sessionId),
        () => {},
      )
    )
  }
  looked(sessionId: string): void {
    this.#sessions?.looked(sessionId)
  }
  readEarlier(sessionId: string, rows?: Around, isClose?: boolean): Promise<void> {
    return this.#sessions!.readEarlier(sessionId, rows, isClose)
  }
  readLater(sessionId: string, rows?: Around): Promise<void> {
    return this.#sessions!.readLater(sessionId, rows)
  }
  isOpen(sessionId: string): boolean {
    return this.#sessions?.isOpen(sessionId) ?? false
  }
  hasEntry(sessionId: string, seq: number): boolean {
    return this.#sessions?.hasEntry(sessionId, seq) ?? false
  }
  readAt(sessionId: string, seq: number): Promise<boolean> {
    return this.#sessions!.readAt(sessionId, seq)
  }
  stay(sessionId: string): void {
    this.#sessions?.stay(sessionId)
  }
  seesEnd(sessionId: string, sees: boolean): void {
    this.#sessions?.seesEnd(sessionId, sees)
  }
  toEnd(sessionId: string): Promise<void> {
    return this.#sessions!.toEnd(sessionId)
  }
  readEnd(sessionId: string): void {
    this.#sessions?.readEnd(sessionId)
  }
  seen(): void {
    this.#sessions?.seen()
  }
  rest(): void {
    this.#sessions?.rest()
  }
  keep(): void {
    this.#sessions?.keep()
  }

  /** `front`: the tab beside it that the person looked at last. */
  async prompt(sessionId: string, prompt: PromptContent[], front?: string): Promise<void> {
    let id = this.#idOf("now", sessionId, prompt)
    if (this.#receipts) id = (await this.#receipts.prepare("now", prompt, id, sessionId)).id
    fromHere.add(id)
    // From an older node it would be there twice.
    const knowsAgain = this.#known.protocol >= PROMPT_IDS_SINCE
    const takeAway = (knowsAgain && this.#sessions?.expect(sessionId, id, prompt)) || (() => {})
    const send = () =>
      this.#orLost(
        this.#surely(
          () => this.request("session/prompt", { sessionId, prompt, id, ...(front !== undefined && { front }) }),
          AWAY_MS,
        ),
        () => ({ way: "now", sessionId, id, prompt }),
      ).catch((error: unknown) => {
        takeAway()
        throw error
      })
    return this.#sessions?.atEnd(sessionId, send) ?? send().then(() => {})
  }

  /** Sends this in the place of a prompt. Done when what came of that one is gone here, too. */
  async edit(
    sessionId: string,
    seq: number,
    prompt: PromptContent[],
    stops?: boolean,
    restore?: string,
  ): Promise<void> {
    const id = madeId()
    fromHere.add(id)
    await this.#surely(() => {
      // A reconnect after preview can reach an older node that ignores the restore field.
      if (restore && this.#known.protocol < RESTORE_FILES_SINCE)
        throw new Error("This node cannot restore files. Edit the message again.")
      return this.request("session/edit", { sessionId, seq, prompt, id, stops, restore })
    }, AWAY_MS)
    await this.#sessions?.afterCut(sessionId)
  }

  /** Has the node send it at that time. */
  async promptLater(sessionId: string, prompt: PromptContent[], at: number): Promise<void> {
    const id = this.#idOf("later", sessionId, prompt)
    const sent = this.#surely(() => this.request("session/send_later", { sessionId, prompt, id, at }), AWAY_MS)
    await this.#orLost(sent, () => ({ way: "later", sessionId, id, prompt }))
  }

  /** The one it had when it was sent before, if nobody knows whether that arrived. */
  #idOf(way: string, sessionId: string, prompt: PromptContent[]): string {
    const isIt = (one: Lost) => one.way === way && one.sessionId === sessionId && isSamePrompt(one.prompt, prompt)
    return this.#lost.find(isIt)?.id ?? madeId()
  }

  /** Remembers what goes back to the person without an answer, until the node has said something of it. */
  async #orLost<T>(sent: Promise<T>, lost: () => Lost | "" | undefined): Promise<T> {
    const remember = (isLost: boolean) => {
      const one = lost()
      if (one && !isLost) this.#receipts?.forget(one.id)
      if (one) this.#lost = [...this.#lost.filter(({ id }) => id !== one.id), ...(isLost ? [one] : [])]
    }
    try {
      const result = await sent
      remember(false)
      return result
    } catch (error) {
      remember(error instanceof Disconnected)
      throw error
    }
  }

  /** What the person has back is there after all: a second time it would be done twice. */
  #haveArrived(sessionId: string, isHere: (id: string) => boolean): void {
    const arrived = this.#lost.filter((one) => one.sessionId === sessionId && isHere(one.id))
    if (arrived.length === 0) return
    this.#lost = this.#lost.filter((one) => !arrived.includes(one))
    for (const { id } of arrived) this.#receipts?.forget(id)
    for (const { way, prompt } of arrived)
      unsent.change(way.startsWith(FIRST) ? NEW_CHAT : sessionId, (now) => hadArrived(now, prompt))
  }

  /** Takes a prompt that waits back. It is nowhere else then, so its answer is waited for however long it takes. */
  unqueue(sessionId: string, promptId: string): Promise<PromptContent[] | null> {
    // Who asks for it a second time meanwhile would get it twice.
    if (this.#unqueuing.has(promptId)) return Promise.resolve(null)
    this.#unqueuing.add(promptId)
    return this.#surely((again) =>
      this.request("session/unqueue", { sessionId, promptId, ...(again && { again }) }),
    ).finally(() => this.#unqueuing.delete(promptId))
  }

  /**
   * Asks for what a node does once, however often it is asked: when the connection goes before the answer, nobody knows
   * whether it arrived. With `most` it also waits where there is none to begin with, as on a phone that has just come
   * back to the page, and fails without a new one within so many ms. Without `most` it then fails at once.
   */
  async #surely<T>(ask: (again: boolean) => Promise<T>, most?: number): Promise<T> {
    let tried = 0
    for (let again = false; ; again = true) {
      const wasOnline = this.#link.status === "online"
      try {
        return await ask(again)
      } catch (error) {
        if (!(error instanceof Disconnected) || this.#isOver) throw error
        if (wasOnline) tried++
        // Its computer is known to be off.
        else if (most === undefined || this.#link.away) throw error
        if (most !== undefined && tried === MOST_TRIES) throw error
        const isBack = new Promise<true>((resolve) => this.#waiting.push(() => resolve(true)))
        const isThere = most === undefined ? await isBack : await Promise.race([isBack, this.#hope(most)])
        if (!isThere) throw error
      }
    }
  }

  /** Some of a file of that computer, for the page itself. A connection that goes and comes back does no harm. */
  piece(which: Omit<Params<"disk/piece">, "channel">): Promise<Uint8Array<ArrayBuffer>> {
    return this.#surely(() => this.parts.ofDisk(which), AWAY_MS)
  }

  /** Until so many ms are over in which the page runs, or no new connection will be of use. */
  async #hope(ms: number): Promise<false> {
    const isOfNoUse = () => this.#isOver || this.#link.status === "outdated" || this.#link.status === "locked"
    for (let left = ms; left > 0 && !isOfNoUse(); left -= 500) await awake(500)
    return false
  }

  /**
   * Waits for a connection as a prompt does, and shows meanwhile. A question has one answer: the same one again is the
   * one on its way, and another one is refused.
   */
  #answer(params: Params<"session/answer">): Promise<null> {
    const { sessionId, requestId, answer } = params
    const key = `${sessionId} ${requestId}`
    const said = JSON.stringify(answer)
    const going = this.#answering.get(key)
    if (going?.said === said) return going.sent
    if (going) return Promise.reject(new Error("Your first answer is still on its way"))
    const settle = this.#sessions?.answer(sessionId, requestId, answer) ?? (() => {})
    const sent = this.#surely(async (again) => {
      try {
        return await this.#link.request("session/answer", params)
      } catch (error) {
        if (!again || (error as Error).message !== NOT_OPEN) throw error
        // It arrived the first time, or nobody waits for one any more. The log says which: what it does not have goes.
        settle(true)
        return null
      }
    }, AWAY_MS)
      .then(
        (result) => {
          settle(false)
          return result
        },
        (error: unknown) => {
          settle(true)
          throw error
        },
      )
      .finally(() => this.#answering.delete(key))
    this.#answering.set(key, { said, sent })
    return sent
  }

  /** What the person changes with it shows at once, and is as it was when it fails. */
  request<M extends Method>(method: M, params: Params<M>): Promise<Results[M]> {
    if (method === "session/answer") return this.#answer(params as Params<"session/answer">) as Promise<Results[M]>
    const asked = this.#link.request(method, params)
    const change = earlyOf(method, params)
    if (!change) return asked
    this.#early.add(change)
    this.#show({})
    return asked.finally(() => {
      this.#early.delete(change)
      this.#show({})
    })
  }

  /** How the agents are now. One that was installed since can be chosen from here on. `quick`: only which there are. */
  async readAgents(quick = false): Promise<AgentInfo[]> {
    const found = await this.request("agent/list", { quick })
    this.#show({
      agents: found.flatMap(({ id, name, installed, inTerminal = false, icon }) =>
        installed ? [{ id, name, inTerminal, icon }] : [],
      ),
    })
    return found
  }

  /** Another sign-in begins. */
  forgetSignInPage(agent: string): void {
    const { [agent]: _, ...signInPages } = this.#known.signInPages
    this.#show({ signInPages })
  }

  /**
   * Takes a chat, a server or an agent away here at once. The node hears of it with `done`; until then `undo` brings it back.
   * Without a connection by then it stays away, and the node hears of it with the next one.
   */
  takeAway(kind: Leaving, id: string): { undo: () => void; done: () => Promise<void> } {
    const key = `${kind} ${id}`
    const back = () => {
      if (this.#leaving.delete(key)) this.#show({})
    }
    const isThere = () => {
      if (kind === "session") return this.has(id)
      const { servers, agents, config } = this.#known
      if (kind === "own") return config[id as OwnApp]
      return kind === "server" ? servers.some(({ name }) => name === id) : agents.some((agent) => agent.id === id)
    }
    const remove = () => {
      if (kind === "session") return this.request("session/remove", { sessionId: id })
      if (kind === "own") return this.request("config/set", { [id]: false })
      return kind === "server" ? this.request("server/remove", { name: id }) : this.request("agent/remove", { id })
    }
    const ask = async (): Promise<void> => {
      try {
        await remove()
      } catch (error) {
        if (!(error instanceof Disconnected)) throw error
        await new Promise<void>((resolve) => this.#waiting.push(resolve))
        // The node may have done it before the connection went.
        if (isThere()) await ask()
      }
    }
    let asked: Promise<void> | undefined
    // The node's own news came first. If it could not, it is there again.
    const tell = () => (asked ??= ask().finally(back))
    this.#leaving.set(key, tell)
    this.#show({})
    return {
      undo: () => {
        if (!asked) back()
      },
      done: async () => {
        if (this.#leaving.get(key) === tell) await tell()
      },
    }
  }

  /** Does not wait any longer with what is leaving: the page closes, or a name is needed again. */
  async settle(): Promise<void> {
    // Nobody can be told now, and nobody waits for that.
    if (this.#link.status !== "online") return
    await Promise.allSettled([...this.#leaving.values()].map((tell) => tell()))
  }

  closeTabs(sessionId: string, tabIds: string[]): Promise<null> {
    const closing = new Set(tabIds)
    this.#showTabs(sessionId, (tabs) => tabs.filter(({ id }) => !closing.has(id)))
    return this.request("bench/close", { sessionId, tabIds })
  }

  moveTab(sessionId: string, tabId: string, to: number): Promise<null> {
    this.#showTabs(sessionId, (tabs) => {
      const tab = tabs.find(({ id }) => id === tabId)
      return tab ? tabs.filter((one) => one !== tab).toSpliced(to, 0, tab) : tabs
    })
    return this.request("bench/move", { sessionId, tabId, to, all: true })
  }

  /** The person has gone to this tab. One that the agent has opened stays while the chat is in use after that. */
  keepTab(sessionId: string, tabId: string): void {
    if (this.#link.status !== "online" || this.#known.protocol < KEEPS_TABS_SINCE) return
    if (!this.tabsOf(sessionId).some(({ id, byAgent, seen }) => id === tabId && byAgent && !seen)) return
    this.#showTabs(sessionId, (tabs) => tabs.map((tab) => (tab.id === tabId ? { ...tab, seen: true } : tab)))
    // It was only looked at: that is no reason to say anything.
    this.request("bench/keep", { sessionId, tabId }).catch(() => {})
  }

  /** Takes a tab to another session, where it is the last. */
  async sendTab(sessionId: string, tabId: string, to: string): Promise<string> {
    const tabs = this.tabsOf(sessionId)
    const was = tabs.findIndex(({ id }) => id === tabId)
    const tab = tabs[was]
    // There can be one Desktop in each.
    const hadOne = this.tabsOf(to).some(({ id }) => id === tabId)
    if (tab) this.#pass(tab, sessionId, to)
    try {
      return await this.request("bench/send", { sessionId, tabId, to })
    } catch (error) {
      if (tab) this.#pass(tab, to, sessionId, was)
      if (tab && hadOne) this.#showTabs(to, (tabs) => [...tabs, tab])
      throw error
    }
  }

  /** It is in the other one first, as with the node: what runs in it goes on, and does not end with its old place. */
  #pass(tab: BenchTab, from: string, to: string, at = Infinity): void {
    this.#adopt(to, [tab])
    this.#showTabs(to, (tabs) => tabs.filter(({ id }) => id !== tab.id).toSpliced(at, 0, tab))
    this.#showTabs(from, (tabs) => tabs.filter(({ id }) => id !== tab.id))
  }

  tabsOf(sessionId: string): BenchTab[] {
    const { global } = this.#known
    return global?.session.id === sessionId ? global.bench.tabs : this.session(sessionId).state.bench.tabs
  }

  /** What the person did to the tabs shows at once: one that was dropped must not jump back until the node knows. */
  #showTabs(sessionId: string, change: (tabs: BenchTab[]) => BenchTab[]): void {
    const { global, running } = this.#known
    if (running?.some((one) => one.sessionId === sessionId))
      this.#show({
        running: running.map((one) => (one.sessionId === sessionId ? { ...one, tabs: change(one.tabs) } : one)),
      })
    if (global?.session.id === sessionId)
      this.#show({ global: { ...global, bench: { ...global.bench, tabs: change(global.bench.tabs) } } })
    this.#sessions?.changeTabs(sessionId, change)
  }

  #start(): void {
    if (this.#started) return
    this.#started = true
    this.#link.start()
  }

  #hear(event: NodeEvent): void {
    switch (event.event) {
      case "hello":
        judgeKey(true)
        // It went with the connection it was made on.
        this.#draft = undefined
        clearTimeout(this.#patience)
        this.#toldAs = undefined
        // The rest may mean something else there.
        if (this.#link.status === "outdated")
          return this.#show({ protocol: event.protocol, understood: false, name: event.name, update: event.update })
        const device = event.device ?? event.machineHash
        if (device !== this.#device) {
          this.#device = device
          this.#receipts = undefined
          try {
            if (device && crypto.subtle && event.protocol >= PROMPT_IDS_SINCE)
              this.#receipts = new Receipts(device, sessionStorage)
          } catch {
            // A browser may deny storage.
          }
        }
        if (event.gone) event.sessions = this.#allOf(event.sessions, event.gone)
        this.#toldAs = event.toldAs
        this.#tell(event)
        if (event.global) this.#keepBench(event.global.session.id, event.global.bench.tabs)
        this.#sessions?.online()
        // Its chat is in the list, though it may be there for what somebody else has sent.
        for (const { way, sessionId } of this.#lost)
          if (way.startsWith(FIRST) && this.has(sessionId)) void this.readAhead(sessionId)
        // Also one that was opened behind another, or has a new connection there.
        if (isHidden()) this.#sessions?.rest()
        void this.talks?.only(event.sessions.map(({ id }) => id))
        this.terminals.online()
        this.gives.online()
        this.apps.connected()
        for (const goOn of this.#waiting.splice(0)) goOn()
        return
      case "session_removed": {
        const { sessionId } = event
        this.#sessions?.forget(sessionId)
        unsent.drop(sessionId)
        unsent.drop(editOf(sessionId))
        this.#keepBench(sessionId, [])
        this.apps.keep(sessionId, [])
        const { sessions, sides } = this.#known
        void this.talks?.only([...sessions, ...sides].map(({ id }) => id).filter((id) => id !== sessionId))
        return this.#tell(event)
      }
      case "global": {
        const { global } = this.#known
        if (!global) return
        this.#tell(event)
        return this.#keepBench(global.session.id, event.bench.tabs)
      }
      case "desktop_closed":
        return this.desktop.ended(event.channel, event.taken)
      case "web_closed":
        return this.web.ended(event.channel, event.taken, event.why)
      case "file_wanted":
        return void this.gives.hear(event.channel, event.want)
      case "app_call":
        return void this.apps.use(event)
      case "web_wanted":
        return this.web.onWanted?.(event.sessionId, event.tabId, event.url)
      case "notice":
        return this.onNotice(event.notice)
      case "appearance":
        return this.onAppearance(event.appearance)
      case "log_cut":
        return this.#sessions?.hearCut(event.sessionId, event.seq)
      case "state":
        return this.#sessions?.hearState(event.sessionId, event.state)
      case "log":
        return this.#sessions?.hearLog(event.sessionId, event.entries)
      default:
        return this.#tell(event)
    }
  }

  /** With those that have not changed since the last connection, which the node does not say again. */
  #allOf(changed: Session[], gone: string[]): Session[] {
    const { sessions, sides } = this.#known
    const others = new Set([...gone, ...changed.map(({ id }) => id)])
    return [...changed, ...[...sessions, ...sides].filter(({ id }) => !others.has(id))]
  }

  /** Shows what the node said of itself. */
  #tell(event: NodeEvent): void {
    const change = told(this.#known, event)
    if (change) this.#show(change)
  }

  #keepTabs(sessionId: string, { bench: { tabs }, terminal }: SessionState): void {
    // Once it has a chat its terminal is in a tab, and may be closed.
    const hasOwn = terminal && !this.#known.sessions.some(({ id, agent }) => id === sessionId && agent !== undefined)
    this.#keepBench(sessionId, tabs, hasOwn ? [terminal, ...tabs] : tabs)
  }

  /** What runs in a tab ends with it. One that came from another session has brought it along. */
  #keepBench(sessionId: string, tabs: BenchTab[], terminals: { id: string }[] = tabs): void {
    this.#adopt(sessionId, tabs)
    for (const [of, its] of this.#appTabs(sessionId, tabs)) this.apps.keep(of, its)
    this.web.keep(sessionId, tabs)
    this.terminals.keep(sessionId, terminals)
  }

  /** Whose Apps are in these tabs. Those of another chat of the session are in the session's: it has none of its own. */
  #appTabs(sessionId: string, tabs: BenchTab[]): [of: string, tabs: BenchTab[]][] {
    const chats = this.#known.sides.filter(({ full }) => full)
    if (chats.some(({ id }) => id === sessionId)) return []
    const of = (chat?: string) => tabs.filter((tab) => (tab.kind === "app" ? tab.chat : undefined) === chat)
    return [
      [sessionId, of()],
      ...chats
        .filter(({ parentSessionId }) => parentSessionId === sessionId)
        .map(({ id }): [string, BenchTab[]] => [id, of(id)]),
    ]
  }

  #adopt(sessionId: string, tabs: BenchTab[]): void {
    for (const [of, its] of this.#appTabs(sessionId, tabs)) this.apps.adopt(of, its)
    this.web.adopt(sessionId, tabs)
    this.terminals.adopt(sessionId, tabs)
  }

  #show(change: Partial<NodeView>): void {
    this.#known = { ...this.#known, ...change }
    const { sessions, sides, servers, agents, removedAgents, config } = this.#known
    const isLeaving = ({ id }: Agent) => this.#leaving.has(`agent ${id}`)
    const view =
      this.#leaving.size === 0
        ? this.#known
        : {
            ...this.#known,
            sessions: sessions.filter(({ id }) => !this.#leaving.has(`session ${id}`)),
            sides: sides.filter(({ id }) => !this.#leaving.has(`session ${id}`)),
            servers: servers.filter(({ name }) => !this.#leaving.has(`server ${name}`)),
            agents: agents.filter((agent) => !isLeaving(agent)),
            config: { ...config, git: config.git && !this.#leaving.has("own git") },
            // Its chats still show its name and its mark.
            removedAgents: [...removedAgents, ...agents.filter(isLeaving)],
          }
    this.#view = [...this.#early].reduce((all, change) => change(all), view)
    this.#calm = calmed(this.#calm, this.#view)
    for (const listener of this.#listeners) listener()
  }
}

/** As that computer said last. */
const mayGoStraight = (computerId: string): boolean =>
  nodes.view().places.find(({ id }) => id === computerId)?.view.config.directLines !== false

/** Opens the way to the node this page comes from, or to that of another computer. */
const connectTo =
  (computerId?: string) =>
  (since?: string): LinkSocket => {
    if (!HOSTED) return openLink(computerId, since)
    const socket = new PageSocket()
    // Loaded only here: a page of a computer has no use for it.
    const play = async () => {
      if (computerId === undefined) (await import("./far/own-node")).playOwn(socket)
      else (await import("./far/far-socket")).playFar(socket, computerId, () => mayGoStraight(computerId), since)
    }
    play().catch(() => socket.lose())
    return socket
  }

/** For the chats on a computer. An App finds what it kept wherever it is opened: it goes by the computer of its server. */
const keepingOf = (computerId: string): Keeping => ({
  load: async () => (await import("./app-storage")).appStorage,
  boxOf: (server) => {
    const { name, of = computerId } = serverOfKey(server)
    return `${of === node.view().here ? OWN : of} ${name}`
  },
})

/**
 * The node that serves this page, or in development the one behind Vite: whose settings the pages show. A gateway's page
 * has none, and plays it itself.
 */
export const node = new NodeStore(connectTo(), undefined, talksOf(OWN), keepingOf(OWN))
// A phone drops the connections of a page nobody looks at: they are made again at once, not with the next try.
if (typeof window !== "undefined") {
  const back = () => {
    if (document.visibilityState !== "visible") return
    node.hurry()
    for (const place of nodes.view().places) {
      place.node.hurry()
      place.node.seen()
    }
  }
  window.addEventListener("online", back)
  window.addEventListener("pageshow", back)
  // Android's browsers do not say "online" behind a VPN, nor when the phone goes from Wi-Fi to its own network. Before
  // that they may say that they have none.
  const { connection } = navigator as Navigator & { connection?: EventTarget & { type?: string } }
  connection?.addEventListener("typechange", () => {
    if (connection.type !== "none" && connection.type !== "unknown") window.dispatchEvent(new Event("online"))
  })
  document.addEventListener("visibilitychange", back)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return
    for (const { node } of nodes.view().places) {
      node.keep()
      node.rest()
    }
  })
}

/** That one and the other computers', whose chats the pages show too. */
export const nodes = new Nodes(
  node,
  (computerId, kept) => new NodeStore(connectTo(computerId), kept, talksOf(computerId), keepingOf(computerId)),
  HOSTED ? undefined : () => isOwnHost(location.hostname),
)

/** What is drawn hears of them here, and no more than once in each frame. */
const hear = byFrame(nodes.subscribe)

/**
 * What `read` makes of all the computers. Draws again only when that is another: the same thing in them, a text or a
 * number. What is made anew each time, such as a list, needs `isSame`.
 */
export function useOfNodes<T>(read: () => T, isSame: (last: T, now: T) => boolean = Object.is): T {
  const last = useRef<{ is: T }>(undefined)
  const held = () => {
    const now = read()
    if (!last.current || !isSame(last.current.is, now)) last.current = { is: now }
    return last.current.is
  }
  return useSyncExternalStore(hear, held, held)
}

/** The one's that this page comes from. A gateway's page plays it itself: it is online, and has no chats. */
export const useNode = (): CalmView => useSyncExternalStore(hear, node.calm, () => nothingYet)
const placesNow = () => nodes.view().places
/** All the computers. */
export const usePlaces = (): Place[] => useOfNodes(placesNow)
const livePlacesNow = () => nodes.view().live
/** The same with all they tell, so drawn again with each word of any: only for a small part that shows what goes on. */
export const useLivePlaces = (): LivePlace[] => useOfNodes(livePlacesNow)
/** One of the things that a computer tells of often. What is picked is in the view as it is, not made from it. */
export const useOften = <T>({ node: there }: Pick<Place, "node">, pick: (view: NodeView) => T): T =>
  useOfNodes(() => pick(there.view()))
/**
 * The chats of all of them, the newest first. Until they are `shown` it only hears of those that come or go: to draw
 * those for the first time takes long, and is done by then.
 */
export function useSessions(shown = true) {
  const last = useRef(nodes.view().sessions)
  return useOfNodes(() => {
    const { sessions } = nodes.view()
    if (shown || sessions.length !== last.current.length) last.current = sessions
    return last.current
  })
}

/** The mark of an agent that Veynode has none for: from whichever computer has it. */
export function useAgentMark(agent: string | undefined): string | undefined {
  const read = () => {
    for (const { view } of nodes.view().places)
      for (const { id, icon } of [...view.agents, ...view.removedAgents])
        if (id === agent && icon !== undefined) return icon
    return undefined
  }
  return useOfNodes(read)
}

/** What the pages call the computer they come from: the person may sit at it, or have the page on a phone. */
export function useOwnName(): { isHere: boolean; name: string } {
  const { isHere = false, name = "" } = usePlaces().find(({ id }) => id === undefined) ?? {}
  return { isHere, name: isHere ? "this computer" : name || "your computer" }
}

/** The computer a session is on, whose node is asked about it. */
export function usePlace(sessionId: string): Place {
  return useOfNodes(() => nodes.of(sessionId))
}

/** The same, but undefined where no computer that is there has it. */
export function usePlaceWith(sessionId: string): Place | undefined {
  const read = () => {
    const place = nodes.of(sessionId)
    return place.node.has(sessionId) ? place : undefined
  }
  return useOfNodes(read)
}

/** The computer that others know by this id. `of`: as in an App. Undefined for none, and for one that is gone. */
export function usePlaceAt(of: string | undefined): Place | undefined {
  return useOfNodes(() => (of === undefined ? undefined : nodes.at(of)))
}

const namesNow = () => JSON.stringify(nodes.view().places.map(({ device, name }) => [device, name]))
/** What the computers are called, by the ids that others know them by. Another one only when a name is. */
export function useNameOf(): (of: string) => string | undefined {
  const names = useOfNodes(namesNow)
  const all = new Map(JSON.parse(names) as [string | null, string][])
  return (of) => all.get(of)
}

/** A chat by its id, also one that is in no list. */
export function useAnySession(sessionId: string): Session | undefined {
  return useOfNodes(() => {
    const { sessions, sides } = nodes.of(sessionId).node.view()
    return sessionIn(sessions, sessionId) ?? sessionIn(sides, sessionId)
  })
}
