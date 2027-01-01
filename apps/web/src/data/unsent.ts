import {
  attach,
  type Attachment,
  attachPath,
  attachSelection,
  haveRead,
  nothingUnsent,
  type Unsent,
} from "@veynode/chat/log"
import { type FileSelection, readSelection, type SentSelection } from "@veynode/protocol"
import { atom, getDefaultStore, useAtomValue, useAtomValueRawSync } from "jotai"
import { useCallback, useMemo } from "react"

type Change = (now: Unsent) => Unsent

/**
 * What was written and not sent, by chat. A page goes when the person goes back or the window changes
 * between phone and wide; this stays. `kept-unsent.ts` brings it back in a page that is loaded again.
 */
const keptAtom = atom<ReadonlyMap<string, Unsent>>(new Map())
const store = getDefaultStore()
const clears = new Set<() => void>()

/**
 * Where on the screen something was that is added: a place that shows the same as its picture, or a point. `phone`: the
 * composer is in sight there too, as the person goes to it with this ("leads") or as it lay right under it ("under").
 */
export type AddedFrom =
  | { x: number; y: number }
  | { x: number; y: number; width: number; height: number; phone?: "leads" | "under" }
/** True: it carries the thing off from where it was, such as by flying a copy of it to the composer. */
type OnAdded = (chat: string, one: Attachment, from: AddedFrom | undefined) => boolean
const listeners = new Set<OnAdded>()

/** Tells of the first: a long picture is several. True if one of those told carries it off. */
function added(chat: string, [one]: Attachment[], from: AddedFrom | undefined): boolean {
  if (!one || !unsent.of(chat).attached.includes(one)) return false
  return notify(chat, one, from)
}

function notify(chat: string, one: Attachment, from?: AddedFrom): boolean {
  return [...listeners].map((listener) => listener(chat, one, from)).includes(true)
}

/** Also for a page that is gone: a file is read, or a message comes back, after the person has left. */
export const unsent = {
  of: (chat: string): Unsent => store.get(keptAtom).get(chat) ?? nothingUnsent,

  /** Of every chat that has some. */
  all: (): ReadonlyMap<string, Unsent> => store.get(keptAtom),

  /** Until the returned function is called. */
  follow: (onChange: () => void): (() => void) => store.sub(keptAtom, onChange),

  change(chat: string, change: Change): void {
    const now = unsent.of(chat)
    const next = change(now)
    if (next === now) return
    const kept = new Map(store.get(keptAtom))
    const isEmpty = next.text === "" && next.attached.length + next.sending.length + next.reading.length === 0
    if (isEmpty && !next.starting) kept.delete(chat)
    else kept.set(chat, next)
    store.set(keptAtom, kept)
  },

  /** Puts words behind those that are there, for the person to read, change and send. */
  add(chat: string, text: string): void {
    unsent.change(chat, (now) =>
      now.starting ? now : { ...now, text: now.text.trim() ? `${now.text.trimEnd()}\n${text}` : text },
    )
  },

  /** What was selected in a terminal, a file or a chat goes along with the next words. */
  addSelection(chat: string, selection: SentSelection): void {
    unsent.addAll(chat, [attachSelection(selection)])
  },

  addAll(chat: string, attached: Attachment[], from?: AddedFrom): void {
    unsent.change(chat, (now) => (now.starting ? now : { ...now, attached: [...now.attached, ...attached] }))
    added(chat, attached, from)
  },

  addFile(chat: string, path: string): void {
    unsent.addFiles(chat, [path])
  },

  /** A drop changes the draft once, but each new card flies in. Only whole files are unique by path. */
  addFiles(chat: string, files: readonly (string | FileSelection)[]): void {
    const now = unsent.of(chat)
    if (now.starting || !files.length) return
    const paths = new Set<string>()
    for (const { content } of now.attached) if (content.type === "path") paths.add(content.path)
    const fresh: Attachment[] = []
    for (const file of files) {
      if (typeof file !== "string") fresh.push(attachSelection(file))
      else if (!paths.has(file)) {
        paths.add(file)
        fresh.push(attachPath(file))
      }
    }
    if (!fresh.length) return
    const attached = [...now.attached, ...fresh]
    unsent.change(chat, (draft) => ({ ...draft, attached }))
    for (const one of fresh) notify(chat, one)
  },

  /** What was made here, such as a picture of a screen, goes along with the next words. True: it flies there. */
  async addMade(chat: string, file: File, from?: AddedFrom): Promise<boolean> {
    const made = attach(file)
    await unsent.addComing(chat, file.name, made)
    return added(chat, await made, from)
  },

  /**
   * What is on its way to go along with the next words. They wait for it. `to`: it takes the place of that one.
   * `giveUp`: the person does not want it any more.
   */
  async addComing(
    chat: string,
    name: string,
    coming: Promise<Attachment[]>,
    { to, giveUp = () => {} }: { to?: Attachment; giveUp?: () => void } = {},
  ): Promise<void> {
    const one = { name, giveUp, to }
    unsent.change(chat, (now) => (now.starting ? now : { ...now, reading: [...now.reading, one] }))
    /** It may have been moved meanwhile. */
    const where = () => [...unsent.all()].find(([, { reading }]) => reading.includes(one))?.[0] ?? chat
    const made = await coming.catch((error: unknown) => {
      unsent.change(where(), (now) => haveRead(now, one))
      throw error
    })
    unsent.change(where(), (now) => haveRead(now, one, made))
  },

  /** Goes along with the next words of another chat instead, with what is still being read for it. */
  move(from: string, to: string, one: Attachment): void {
    const { attached, reading } = unsent.of(from)
    if (from === to || !attached.includes(one) || unsent.of(from).starting || unsent.of(to).starting) return
    const its = reading.filter((other) => other.to === one)
    unsent.change(from, (now) => ({
      ...now,
      attached: now.attached.filter((other) => other !== one),
      reading: now.reading.filter((other) => !its.includes(other)),
    }))
    unsent.change(to, (now) => ({ ...now, attached: [...now.attached, one], reading: [...now.reading, ...its] }))
  },

  /** Something of the app was added, and not by the composer itself. Until the returned function is called. */
  onAdded(listener: OnAdded): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  drop: (chat: string): void => unsent.change(chat, () => nothingUnsent),
  clear(): void {
    store.set(keptAtom, new Map())
    for (const listener of clears) listener()
  },
  /** Everything is to go, also what this page does not know of. Until the returned function is called. */
  onClear(listener: () => void): () => void {
    clears.add(listener)
    return () => clears.delete(listener)
  },
}

/** The window of another app that was added last. */
export const windowIn = ({ attached }: Unsent): Attachment | undefined =>
  attached.findLast(({ content }) => {
    const selection = content.type === "text" ? readSelection(content.text) : undefined
    return selection !== undefined && "app" in selection
  })

/** The chat that is not started yet. A session's id is never this. */
export const NEW_CHAT = "new"
/**
 * What is written behind its first message while that is on its way, for any page that shows it so. It goes along to the
 * chat, and as with `editOf` a page that is loaded again would not know what it is.
 */
export const AFTER_FIRST = "new after"

const EDIT = "edit "
/** A message that is being changed. It has a place of its own, so that what the person was writing stays. */
export const editOf = (sessionId: string) => `${EDIT}${sessionId}`
/** That is not kept for a page that is loaded again: it would not know what it is. */
export const isEdit = (chat: string) => chat.startsWith(EDIT)
/** The chat whose page has this composer. */
export const chatOf = (chat: string) => (isEdit(chat) ? chat.slice(EDIT.length) : chat)

/** For the composer of one chat: a session's id, or `NEW_CHAT`. */
export function useUnsent(chat: string): [Unsent, (change: Change) => void] {
  // Drawn before the next key: `useAtomValue` may be later, and that key would then write over what was just added.
  const now = useAtomValueRawSync(useMemo(() => atom((get) => get(keptAtom).get(chat) ?? nothingUnsent), [chat]))
  return [now, useCallback((change) => unsent.change(chat, change), [chat])]
}

/** Whether something of this chat is on its way. Not drawn with each key, as `useUnsent` is. */
export function useIsSending(chat: string): boolean {
  return useAtomValue(useMemo(() => atom((get) => (get(keptAtom).get(chat)?.sending.length ?? 0) > 0), [chat]))
}

/** Whether the first message of a chat is on its way, for who is not to be drawn again with each letter. */
export function useStarting(chat: string): boolean {
  return useAtomValue(useMemo(() => atom((get) => get(keptAtom).get(chat)?.starting ?? false), [chat]))
}
