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

/** `at`: when it was written, which says which copy is the newer one. An older version wrote none. */
type Copy = Partial<Kept> & { at?: number }

/**
 * Twice, each in a database of its own. A phone stops a tab in the background at any moment: one that was just reading
 * or writing then holds that database, and no other page gets an answer from it until the tab is looked at again. The
 * second is asked only when the first has answered or says nothing, so that one tab hardly ever holds both.
 */
const connect = () => ({ main: createStore("veynode-next", "kept"), spare: createStore("veynode-next-spare", "kept") })
let stores = connect()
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

/** So long the other copy waits for an answer from the first. */
const SPARE_AFTER_MS = 500

/** What this page is asking for now. */
const asking = new Set<IDBTransaction>()
const letGo = (transaction: IDBTransaction | undefined) => {
  try {
    transaction?.abort()
  } catch {
    // It is over already.
  }
}
// The last that a page hears before it is stopped, though not each one hears it.
if (typeof document !== "undefined") document.addEventListener?.("freeze", () => asking.forEach(letGo))

/** One question to one copy. Without an answer it is taken back, or it would stand in the way of the next ones. */
async function ask<T>(
  store: UseStore,
  mode: IDBTransactionMode,
  does: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  let transaction: IDBTransaction | undefined
  let isOver = false
  let late: ReturnType<typeof setTimeout> | undefined
  const isLate = new Promise<never>((_, reject) => {
    late = setTimeout(() => reject(new Error("The storage does not answer")), PATIENCE_MS)
  })
  try {
    const answer = store(mode, (records) => {
      transaction = records.transaction
      if (isOver) letGo(transaction)
      else asking.add(transaction)
      return does(records)
    })
    return await Promise.race([answer, isLate])
  } catch (error) {
    letGo(transaction)
    throw error
  } finally {
    isOver = true
    clearTimeout(late)
    if (transaction) asking.delete(transaction)
  }
}

const readCopy = (store: UseStore) =>
  ask(store, "readonly", (records) => get<Copy>(KEPT, async (_, does) => does(records)))
const writeCopy = (store: UseStore, change: (before: Copy | undefined) => Copy) =>
  ask(store, "readwrite", (records) => update<Copy>(KEPT, change, async (_, does) => does(records)))

/** Nothing when it fails or takes longer. */
async function within<T>(answer: Promise<T>, ms: number): Promise<{ is: T } | undefined> {
  let late: ReturnType<typeof setTimeout> | undefined
  const isLate = new Promise<undefined>((resolve) => (late = setTimeout(resolve, ms, undefined)))
  try {
    return await Promise.race([answer.then((is) => ({ is })), isLate])
  } catch {
    return undefined
  } finally {
    clearTimeout(late)
  }
}

/** The first when they are equally old. */
const newer = (one: Copy | undefined, other: Copy | undefined) =>
  !one || (other && (other.at ?? 0) > (one.at ?? 0)) ? other : one

/** `silent`: the copy that did not answer, if one did not. */
type Found = { copy: Copy | undefined; silent: "main" | "spare" | undefined; isSame: boolean }

/** The newer copy, or the one that answers. */
async function readCopies(): Promise<Found> {
  const asked = readCopy(stores.main)
  const main = await within(asked, SPARE_AFTER_MS)
  const askedSpare = readCopy(stores.spare)
  if (!main) {
    const spare = await within(askedSpare, PATIENCE_MS)
    if (spare?.is) {
      asked.catch(() => {})
      return { copy: spare.is, silent: "main", isSame: true }
    }
    return { copy: await asked, silent: spare ? undefined : "spare", isSame: true }
  }
  const spare = await within(askedSpare, SPARE_AFTER_MS)
  return {
    copy: newer(main.is, spare?.is),
    silent: spare ? undefined : "spare",
    isSame: !spare || (spare.is !== undefined && spare.is.at === main.is?.at),
  }
}

/**
 * An iPhone that has just started the app, or had it asleep, may lose the connection to its storage, and gives it with
 * another one a moment later. Whoever is signed in would have to sign in again meanwhile: so for them it goes on trying.
 */
async function surely<T>(does: () => Promise<T>): Promise<T> {
  for (let tried = 1, wait = FIRST_WAIT_MS; ; tried++, wait = Math.min(wait * 2, LAST_WAIT_MS)) {
    try {
      return await does()
    } catch (error) {
      if (tried >= TRIES && !isMarked()) throw error
      stores = connect()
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

async function find(): Promise<Found> {
  const found = await readCopies()
  // Whoever signs out leaves a record that says so. None at all is a storage that is not there yet.
  if (!found.copy && isMarked()) throw new Error("The storage has lost what the mark speaks of")
  // Nor is it believed that nobody is there while the other copy, which may be newer, says nothing.
  if (!found.copy?.signedIn && found.silent && isMarked()) throw new Error("The other copy does not answer")
  return found
}

/** Also what an older version has written, which knew of one copy only. */
async function level(copy: Copy): Promise<void> {
  const dated = { ...copy, at: copy.at ?? 1 }
  for (const store of [stores.spare, stores.main])
    await writeCopy(store, (before) => newer(dated, before) ?? dated).catch(() => {})
}

/** Whether the storage has answered. If not, it is off: what is here lasts as long as the page does. */
async function read(): Promise<boolean> {
  try {
    const { copy, isSame } = await surely(find)
    const found = { ...known(copy), ...unwritten }
    mark(found)
    // Nobody at all may be what a storage says that has lost it. What is here is still somebody's.
    if (found.signedIn) unread.is = false
    become(found)
    if (copy && !isSame) void level(copy)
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
    await surely(async () => {
      const { copy, silent } = await readCopies().catch(() => ({ copy: undefined, silent: undefined }))
      const at = Math.max(Date.now(), (copy?.at ?? 0) + 1)
      const add = (before?: Copy) => ({ ...known(newer(before, copy)), ...(written = { ...unwritten }), at })
      // The one that does not answer comes last: nobody waits for it.
      const [first, second] = silent === "spare" ? [stores.main, stores.spare] : [stores.spare, stores.main]
      const isWritten = await writeCopy(first, add).then(
        () => true,
        () => false,
      )
      // From here on a page that is loaded finds them.
      if (isWritten) mark(now)
      await writeCopy(second, add).catch((error: unknown) => {
        if (!isWritten) throw error
      })
    })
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
