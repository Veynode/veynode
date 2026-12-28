import type { SignedIn } from "@veynode/link"
import { type Config, defaultConfig, type TerminalConfig } from "@veynode/protocol"
import { createStore, get, update, type UseStore } from "idb-keyval"

import { KEPT_AS } from "../hosted"

type Kept = {
  signedIn: SignedIn | undefined
  /** How terminals look here. The rest of it is for computers. */
  config: Config
}

const connect = () => createStore("veynode-next", "kept")
let store = connect()
const KEPT = "kept"

/** Outside of the storage above: that somebody is signed in, so that a storage that fails is not taken for an empty one. */
const MARK = `${KEPT_AS}signed-in`
const isMarked = () => {
  try {
    return localStorage.getItem(MARK) !== null
  } catch {
    return false
  }
}
const mark = ({ signedIn }: Pick<Kept, "signedIn">) => {
  try {
    if (signedIn) localStorage.setItem(MARK, "1")
    else localStorage.removeItem(MARK)
  } catch {
    // Storage is off.
  }
}

const TRIES = 3
const FIRST_WAIT_MS = 100
const LAST_WAIT_MS = 3000
/** It may also never answer. */
const PATIENCE_MS = 3000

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
const listeners = new Set<() => void>()
/** The other tabs: one that hears of it reads anew what is kept. */
const tabs = new BroadcastChannel("veynode-next")
tabs.onmessage = () => void read()

function become(next: Kept): void {
  now = next
  for (const listener of listeners) listener()
}

async function read(): Promise<void> {
  try {
    const found = { ...known(await surely((store) => get<Kept>(KEPT, store))), ...unwritten }
    mark(found)
    become(found)
  } catch {
    // Storage is off: it lasts as long as the page does.
  }
}

/** Here at once, and then in the storage, where another tab may have changed something else. */
async function change(news: Partial<Kept>): Promise<void> {
  Object.assign(unwritten, news)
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
  await read()
  clearTimeout(late)
  setStuck(false)
}

let loaded: Promise<void> | undefined

/** What this browser keeps of itself, in IndexedDB, the same for all its tabs. No script can read the keys in it. */
export const kept = {
  load: () => (loaded ??= begin()),
  /** The storage has not said for long whether somebody is signed in. */
  isStuck: () => isStuck,
  /** They rather sign in again than wait for it. A moment later nobody is signed in here, if it still fails then. */
  giveUp: () => mark({ signedIn: undefined }),
  now: () => now,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  setSignedIn: (signedIn: SignedIn | undefined) => void change({ signedIn }),
  setTerminal: (terminal: Partial<TerminalConfig>) =>
    void change({ config: { ...now.config, terminal: { ...now.config.terminal, ...terminal } } }),
}
