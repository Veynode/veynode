import type { SignedIn } from "@veynode/link"
import { type Config, defaultConfig, type EditorConfig, type TerminalConfig } from "@veynode/protocol"
import { createStore, get, update, type UseStore } from "idb-keyval"

import { KEPT_AS } from "../hosted"
import { unread } from "../unread"
import { unsent } from "../unsent"
import { forgetConnections } from "./connection-log"
import { leaveTrace, noteTraces } from "./traces"

type Kept = {
  signedIn: SignedIn | undefined
  /** How terminals look here. The rest of it is for computers. */
  config: Config
}

const connect = () => createStore("veynode-next", "kept")
let store = connect()
const KEPT = "kept"

/**
 * Outside of the storage above: the account that is signed in, so that a storage that fails is not taken for an empty
 * one. An older version wrote "1", which says nothing of whose it is.
 */
const MARK = `${KEPT_AS}signed-in`
const marked = () => {
  try {
    return localStorage.getItem(MARK)
  } catch {
    return null
  }
}
const isMarked = () => marked() !== null
const mark = ({ signedIn }: Pick<Kept, "signedIn">) => {
  try {
    if (signedIn) localStorage.setItem(MARK, signedIn.account)
    else localStorage.removeItem(MARK)
  } catch {
    // Storage is off.
  }
  // Not "out" from here: a read that finds nobody would write over what the traces are to tell.
  if (signedIn) leaveTrace("in")
}

const TRIES = 5
const FIRST_WAIT_MS = 100
const LAST_WAIT_MS = 3000
/** It may also never answer. */
const PATIENCE_MS = 3000
/** So long it is still tried behind the sign-in, where not even the mark could be read. */
const BEHIND_MS = 60_000

/**
 * An iPhone that has just started the app, or had it asleep, may lose the connection to its storage, and gives it with
 * another one a moment later. Whoever is signed in would have to sign in again meanwhile: so for them it goes on trying.
 */
async function surely<T>(ask: (store: UseStore) => Promise<T>): Promise<T> {
  for (let tried = 1, wait = FIRST_WAIT_MS; ; tried++, wait = Math.min(wait * 2, LAST_WAIT_MS)) {
    let late: ReturnType<typeof setTimeout> | undefined
    try {
      const isLate = new Promise<never>((_, reject) => {
        late = setTimeout(() => reject(new Error("The storage does not answer")), PATIENCE_MS)
      })
      return await Promise.race([ask(store), isLate])
    } catch (error) {
      if (tried >= TRIES && !isMarked()) throw error
      store = connect()
    } finally {
      clearTimeout(late)
    }
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
}

/** Of what is there, which another version may have written, too. */
const known = ({ signedIn, config = defaultConfig }: Partial<Kept> = {}): Kept => ({ signedIn, config })

let now = known()
/** What was changed here and is not in the storage yet: what a read finds may be from before. */
const unwritten: Partial<Kept> = {}
/** Whose mark it was that they gave up waiting for. */
let givenUp: string | null = null
const listeners = new Set<() => void>()
/** The other tabs: one that hears of it reads anew what is kept. */
const tabs = new BroadcastChannel("veynode-next")
tabs.onmessage = () => void read()

function become(next: Kept): void {
  now = next
  for (const listener of listeners) listener()
}

async function find(store: UseStore): Promise<Kept | undefined> {
  const found = await get<Kept>(KEPT, store)
  // Whoever signs out leaves a record that says so. None at all is a storage that is not there yet.
  if (!found && isMarked()) throw new Error("The storage has lost what the mark speaks of")
  return found
}

/** Whether the storage has answered. If not, it is off: what is here lasts as long as the page does. */
async function read(): Promise<boolean> {
  try {
    const found = { ...known(await surely(find)), ...unwritten }
    mark(found)
    // Nobody at all may be what a storage says that has lost it. What is here is still somebody's.
    if (found.signedIn) unread.is = false
    become(found)
    return true
  } catch {
    return false
  }
}

/** The mark is in a storage that may fail along with the other: then somebody signed in is asked to sign in, until this finds them. */
async function readBehind(): Promise<void> {
  const end = Date.now() + BEHIND_MS
  do await new Promise((resolve) => setTimeout(resolve, LAST_WAIT_MS))
  while (!(await read()) && Date.now() < end)
}

/** Here at once, and then in the storage, where another tab may have changed something else. */
async function change(news: Partial<Kept>): Promise<void> {
  Object.assign(unwritten, news)
  if (news.signedIn && unread.is) {
    unread.is = false
    // The computers go from none to theirs, which says nothing of somebody before. Who cannot be told apart is another.
    if (news.signedIn.account !== (givenUp ?? marked())) {
      unsent.clear()
      forgetConnections()
    }
  }
  become({ ...now, ...news })
  try {
    // As they are then: a later change may have been written while this one was tried again.
    let written: Partial<Kept> = {}
    const add = (before?: Kept): Kept => ({ ...known(before), ...(written = { ...unwritten }) })
    await surely((store) => update<Kept>(KEPT, add, store))
    if (unwritten.signedIn === written.signedIn) delete unwritten.signedIn
    if (unwritten.config === written.config) delete unwritten.config
    mark(now)
    tabs.postMessage(null)
  } catch {
    // As above.
  }
}

/** So long somebody waits without a word for what is kept. */
const STUCK_MS = 10_000
let isStuck = false
const setStuck = (stuck: boolean) => {
  if (stuck === isStuck) return
  isStuck = stuck
  become(now)
}

/** It goes on trying also when it is stuck. */
async function begin(): Promise<void> {
  const late = setTimeout(setStuck, STUCK_MS, true)
  const isRead = await read()
  unread.is = !isRead && !("signedIn" in unwritten)
  clearTimeout(late)
  setStuck(false)
  if (!now.signedIn) void noteTraces()
  if (!isRead) void readBehind()
}

let loaded: Promise<void> | undefined

/** What this browser keeps of itself, in IndexedDB, the same for all its tabs. No script can read the keys in it. */
export const kept = {
  load: () => (loaded ??= begin()),
  /** The storage has not said for long whether somebody is signed in. */
  isStuck: () => isStuck,
  /** They rather sign in again than wait for it. A moment later nobody is signed in here, if it still fails then. */
  giveUp: () => {
    givenUp = marked()
    mark({ signedIn: undefined })
    leaveTrace("out")
  },
  now: () => now,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  setSignedIn: (signedIn: SignedIn | undefined) => {
    if (!signedIn) leaveTrace("out")
    void change({ signedIn })
  },
  setTerminal: (terminal: Partial<TerminalConfig>) =>
    void change({ config: { ...now.config, terminal: { ...now.config.terminal, ...terminal } } }),
  setEditor: (editor: Partial<EditorConfig>) =>
    void change({ config: { ...now.config, editor: { ...defaultConfig.editor, ...now.config.editor, ...editor } } }),
}
