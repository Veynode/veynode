import { type FarMention, type Mention as Named, mentionPattern } from "@veynode/protocol"
import { AppSticker, fileSticker, Mention, ShiningText, Sticker, type StickerKind } from "@veynode/ui"
import { createContext, type ReactNode, use } from "react"

import { CommandsContext, commandsIn } from "./commands"

const kinds: Record<Exclude<Named["kind"], "server">, StickerKind> = {
  terminal: "terminal",
  web: "globe",
  desktop: "monitor",
  computer: "monitor",
  app: "monitor",
  chat: "newChat",
  agent: "newChat",
}

/** Draws the icon of what is named after an @. Without one it is that of its kind. */
export const MentionIconContext = createContext(({ kind, name, of }: Named, size: number): ReactNode =>
  kind === "server" ? (
    <AppSticker name={of ?? name} size={size} flat={false} />
  ) : (
    <Sticker kind={kinds[kind]} size={size} flat={false} />
  ),
)

/** Optional tint color for a mention pill (e.g. a computer's color). */
export const MentionTintContext = createContext((_mention: Named): string | undefined => undefined)

export type Found<T> = { from: number; to: number } & (
  | { known: T; path?: undefined }
  | { known?: undefined; path: string }
)

/** As `pathMention` writes it. */
const PATH = /(?<![\w@./-])@(?:"([^"\n]+)"|([^\s@"]+))/g

/** A package and a person are written so too: only what has the ending of a file, or is a folder with its slash. */
const isPath = (path: string) => path.endsWith("/") || /\/[^/]*\.\w+$/.test(path) || fileSticker(path) !== "doc"

type Name = { name: string }

function indexNames(known: Name[]) {
  const byName = new Map<string, number>()
  // The first offered under a name wins, even over a noted name from another computer.
  for (let i = known.length - 1; i >= 0; i--) byName.set(known[i]!.name.toLowerCase(), i)
  return { byName, pattern: mentionPattern(byName.keys()) }
}

/** One pattern per composer, shared by the marks and the outgoing mentions. Icons and computers can change
 * while the names stay the same, so look them up in the current list by position. */
export function reuseNames() {
  let names: string[] = []
  let last: ReturnType<typeof indexNames> | undefined
  return (known: Name[]) => {
    if (last && names.length === known.length && names.every((name, i) => name === known[i]!.name)) return last
    last = indexNames(known)
    names = known.map(({ name }) => name)
    return last
  }
}

function knownIn<T extends Name>(text: string, known: T[], indexOf: typeof indexNames): Found<T>[] {
  const found: Found<T>[] = []
  if (known.length > 0) {
    const { byName, pattern } = indexOf(known)
    for (const { 0: all, 1: name, index } of text.matchAll(pattern)) {
      const at = byName.get(name!.toLowerCase())
      const one = at === undefined ? undefined : known[at]
      if (one) found.push({ from: index, to: index + all.length, known: one })
    }
  }
  return found
}

/** The names after an @ in a text, in their order: those that are known (`name` in any letters), and paths. */
export function mentionsIn<T extends Name>(text: string, known: T[], indexOf = indexNames): Found<T>[] {
  if (!text.includes("@")) return []
  const found = knownIn(text, known, indexOf)
  const named = found.length
  let next = 0
  for (const { 0: all, 1: quoted, 2: plain = "", index } of text.matchAll(PATH)) {
    while (next < named && found[next]!.from < index) next++
    if (next < named && found[next]!.from === index) continue
    const path = quoted ?? plain.replace(/[.,;:!?)\]}'。，、；：！？）]+$/, "")
    if (!isPath(path)) continue
    found.push({ from: index, to: index + (quoted === undefined ? path.length + 1 : all.length), path })
  }
  return named && named < found.length ? found.sort((a, b) => a.from - b.from) : found
}

/** The name that Backspace, or Delete, would take a letter of with the caret there: it goes as a whole. */
export const erasedAt = <T extends { from: number; to: number }>(found: T[], caret: number, key: string) =>
  key === "Backspace"
    ? found.find(({ from, to }) => from < caret && caret <= to)
    : key === "Delete"
      ? found.find(({ from, to }) => from <= caret && caret < to)
      : undefined

type Selected = { words: string; start: number; end: number }

/**
 * What is selected once neither end is inside a name. A single step from one of its ends, as an arrow key takes, goes
 * past it; whatever else gets there, as a click, goes to the nearer end. `last` is what was selected before: what has
 * not moved since stays, as the caret does while a name comes to be around it by typing.
 */
export function keptOut(found: { from: number; to: number }[], now: Selected, last?: Selected) {
  const same = last?.words === now.words ? last : undefined
  if (same?.start === now.start && same.end === now.end) return { start: now.start, end: now.end }
  const out = (at: number, before?: number) => {
    const one = found.find(({ from, to }) => from < at && at < to)
    if (!one) return at
    if (before !== undefined && Math.abs(at - before) === 1) {
      if (before === one.from) return one.to
      if (before === one.to) return one.from
    }
    return at - one.from < one.to - at ? one.from : one.to
  }
  const start = out(now.start, same?.start)
  return { start, end: now.start === now.end ? start : out(now.end, same?.end) }
}

/**
 * What the words name on other computers. What is offered under a name now goes before what it was when it was `noted`:
 * the person sees that one.
 */
export function farIn(
  indexOf: typeof indexNames,
  text: string,
  offered: { name: string; far?: FarMention | undefined }[],
  noted: FarMention[] = [],
): FarMention[] {
  if (!text.includes("@")) return []
  const known = noted.length ? [...offered, ...noted.map((far) => ({ name: far.name, far }))] : offered
  const all = knownIn(text, known, indexOf)
  return [...new Set(all.flatMap(({ known }) => known?.far ?? []))]
}

export const PathIcon = ({ path, size }: { path: string; size: number }) => (
  <Sticker kind={path.endsWith("/") ? "folder" : fileSticker(path)} size={size} flat={false} />
)

/** In the words, here and in the composer. The styles size it again by the text (`--mention-icon`). */
const SIZE = 24

/** Those of the commands that are in no name: a path may have a space and a slash. */
export function apartFrom<T extends { from: number; to: number }>(
  names: { from: number; to: number }[],
  commands: T[],
) {
  // Both lists are in text order. A name ending before this command cannot cover a later one.
  let next = 0
  return commands.filter(({ from, to }) => {
    while (next < names.length && names[next]!.to <= from) next++
    return next === names.length || to <= names[next]!.from
  })
}

/** What the person said: names with their icons, commands, and the words that shine. */
export function SaidText({ text, mentions, words }: { text: string; mentions: Named[]; words: RegExp | undefined }) {
  const iconOf = use(MentionIconContext)
  const tintOf = use(MentionTintContext)
  const commands = use(CommandsContext)
  const names = mentionsIn(text, mentions).map(({ from, to, known, path }) => ({
    ...{ from, to },
    icon: known ? iconOf(known, SIZE) : <PathIcon path={path} size={SIZE} />,
    tint: known ? tintOf(known) : undefined,
  }))
  const inWords = apartFrom(names, commandsIn(text, commands)).map((one) => ({
    ...one,
    icon: undefined,
    tint: undefined,
  }))
  const found = [...names, ...inWords].toSorted((a, b) => a.from - b.from)
  const parts = found.map(({ from, to, icon, tint }, i) => {
    const before = text.slice(found[i - 1]?.to ?? 0, from)
    return [
      <ShiningText key={`${from} before`} text={before} words={words} />,
      <Mention key={from} icon={icon} tint={tint}>
        {text.slice(icon ? from + 1 : from, to)}
      </Mention>,
    ]
  })
  return (
    <>
      {parts}
      <ShiningText text={text.slice(found.at(-1)?.to ?? 0)} words={words} />
    </>
  )
}
