import type { Command, FarMention } from "@veynode/protocol"
import { fileSticker, Sticker, useChoice } from "@veynode/ui"
import { heightSample, VirtualList, type VirtualListHandle } from "@veynode/virtual-list"
import { cn } from "cn"
import { memo, type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { askedAt, bestMatches, pathMention, plain } from "./asked"

/** Something besides files that can be named with an @: an App, a tab. `far`: it is on another computer. */
export type Mention = {
  name: string
  detail: string
  icon: ReactNode
  tint?: string | undefined
  far?: FarMention | undefined
}
export type Mentions = {
  offered: Mention[]
  /** The other chats, the last used first. There can be many: only a few are shown until there are words. */
  chats: Mention[]
  /** The apps of the computer, those that are open first. The same is true of them. */
  apps: Mention[]
  /** The models of the agents. The same is true of them, and none is shown before there are words. */
  models?: Mention[]
  /** The files and folders for the words that `onSearch` was told last. A folder ends with a slash. */
  paths: string[]
  /** What is written after the @. Undefined: nobody asks any more. */
  onSearch: (words: string | undefined) => void
}

/** Of the chats, and of the apps. */
const FEW = 3
const MOST = 8

/** `text`: what stands in the words when it is taken. */
type Suggestion = { id: string; name: string; detail?: string | undefined; icon?: ReactNode; text: string }

const commandRow = ({ name, description }: Command): Suggestion => ({
  id: `/${name}`,
  name: `/${name}`,
  detail: description,
  text: `/${name}`,
})
const mentionRow = ({ name, detail, icon }: Mention): Suggestion => ({
  id: `@${name}`,
  name,
  detail,
  icon,
  text: `@${name}`,
})
type Option = Suggestion | { id: string; path: string }
const textOf = (one: Option) => ("path" in one ? pathMention(one.path) : one.text)

/** Only split paths and make icons for the files in view. */
function pathRow(path: string) {
  const [, folder = "", name = path] = /^(.*\/)?([^/]+\/?)$/.exec(path) ?? []
  const icon = <Sticker kind={path.endsWith("/") ? "folder" : fileSticker(name)} size={20} />
  return { name, detail: folder, icon }
}

const OptionLabel = memo(function OptionLabel({ one }: { one: Option }) {
  const { name, detail, icon } = "path" in one ? pathRow(one.path) : one
  return (
    <>
      {icon}
      <span className="max-w-full flex-none truncate font-medium">{name}</span>
      <span className="min-w-0 truncate text-sm text-muted-foreground">{detail}</span>
    </>
  )
})

const rowClass = "flex gap-2 rounded-xl px-2 py-1.5 text-sm"
const samples = {
  file: heightSample(
    <div className={cn(rowClass, "items-center")}>
      <Sticker kind="folder" size={20} />
      <span>Folder</span>
    </div>,
  ),
  command: heightSample(
    <div className={cn(rowClass, "items-baseline")}>
      <span>/command</span>
    </div>,
  ),
}

type Options = {
  text: string
  caret: number
  /** All there are at the start of the words, and those of them that the agent knows by name elsewhere. */
  commands: Command[]
  named: Command[]
  mentions: Mentions | undefined
  /** Puts it in the place of what is between the two. */
  onTake: (from: number, to: number, words: string) => void
}

/** What a name that is being written could be: arrows move, Enter and Tab take, Escape closes. */
export function useSuggestions({ text, caret, commands, named, mentions, onTake }: Options) {
  const [closed, setClosed] = useState<string>()
  const asked = closed === text ? undefined : askedAt(text, caret)
  const words = asked?.words
  const wanted = asked?.sign === "@" ? words : undefined
  const onSearch = mentions?.onSearch
  useEffect(() => onSearch?.(wanted), [onSearch, wanted])

  const typed = plain(words ?? "")
  const asking = asked?.sign === "@"
  const available = asked?.sign === "/" ? (asked.first ? commands : named) : undefined
  const { offered, chats, apps, models } = mentions ?? {}
  const paths = wanted === undefined ? undefined : mentions?.paths
  // Files and apps arrive separately. A change to one should leave the others in place.
  const files = useMemo(() => {
    const matches: Option[] = []
    for (const path of paths ?? []) {
      // The search may still be for the previous letters.
      if (!typed || plain(path).includes(typed)) matches.push({ id: `@/${path}`, path })
    }
    return matches
  }, [paths, typed])
  const found = useMemo((): Option[] => {
    if (!asking && !available) return []
    if (available) return bestMatches(available, typed).map(commandRow)
    const limit = typed ? MOST : FEW
    const options: Option[] = [
      ...bestMatches(offered ?? [], typed).map(mentionRow),
      ...bestMatches(chats ?? [], typed, limit).map((chat) => ({
        ...mentionRow(chat),
        id: `@chat ${chat.name}`,
      })),
      ...bestMatches(apps ?? [], typed, limit).map((app) => ({
        ...mentionRow(app),
        id: `@app ${app.name}`,
      })),
      ...(typed ? bestMatches(models ?? [], typed, MOST) : []).map((model) => ({
        ...mentionRow(model),
        id: `@model ${model.name}`,
      })),
    ]
    return options.length ? options.concat(files) : files
  }, [asking, available, typed, offered, chats, apps, models, files])
  const ids = useMemo(() => found.map(({ id }) => id), [found])
  const { index: activeIndex, choose, step, listId: id, optionId } = useChoice(ids)
  const chosen = found[activeIndex]
  const take = (one: Option) => {
    if (!asked) return
    // Behind the space, also one that is there: the name is over then.
    onTake(asked.from, text[asked.to] === " " ? asked.to + 1 : asked.to, `${textOf(one)} `)
    choose(undefined)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!chosen || !asked) return
    const isWhole = textOf(chosen).toLowerCase() === asked.sign + asked.words
    if (step(event) !== undefined) return
    if (event.key === "Escape") setClosed(text)
    // A name written out is sent as it is.
    else if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey && !isWhole)) take(chosen)
    else return
    event.preventDefault()
  }

  const rows = useRef<VirtualListHandle>(null)
  // A short menu fits in the overscan. Once virtual, keep the same list as filtering
  // narrows it so the scroll position survives.
  const [wasLong, setWasLong] = useState(false)
  const long = found.length > 64 || (wasLong && found.length > 0)
  if (wasLong !== long) setWasLong(long)
  useLayoutEffect(() => {
    if (chosen) rows.current?.scrollTo(chosen.id)
  })

  const row = (one: Option, index: number) => (
    <div
      key={one.id}
      id={optionId(one.id)}
      role="option"
      aria-selected={index === activeIndex}
      aria-posinset={long ? index + 1 : undefined}
      aria-setsize={long ? found.length : undefined}
      ref={!long && index === activeIndex ? (row) => row?.scrollIntoView({ block: "nearest" }) : undefined}
      className={cn(
        rowClass,
        "path" in one || one.icon ? "items-center" : "items-baseline",
        index === activeIndex && "bg-accent",
      )}
      onPointerMove={() => choose(one.id)}
      // Before the words lose the focus.
      onMouseDown={(event) => {
        event.preventDefault()
        take(one)
      }}
    >
      <OptionLabel one={one} />
    </div>
  )
  const list = found.length > 0 && (
    // A tap in it, or a drag, is not one that puts the keyboard away.
    <div
      data-slot="command-menu"
      data-keyboard-keep=""
      role="listbox"
      aria-label={asked?.sign === "@" ? "Mentions" : "Commands"}
      id={id}
    >
      {long ? (
        <VirtualList
          ref={rows}
          inListbox
          activeIndex={activeIndex}
          items={found}
          samples={samples}
          height={(one, _width, by) => ("path" in one || one.icon ? by.file : by.command)}
        >
          {row}
        </VirtualList>
      ) : (
        found.map(row)
      )}
    </div>
  )
  return {
    list,
    onKeyDown,
    open: chosen && { id, option: optionId(chosen.id) },
    /** Words that were not typed ask for nothing. */
    close: setClosed,
  }
}
