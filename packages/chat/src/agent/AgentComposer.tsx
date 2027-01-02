import { type Command, mediaType, type PromptContent, type SessionState } from "@veynode/protocol"
import { Spinner, toast } from "@veynode/ui"
import { PlayIcon, XIcon } from "lucide-react"
import {
  type ComponentProps,
  memo,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { Composer } from "../composer/Composer"
import { useChatRoom } from "../room/context"
import { type Leaving, leavingFrom } from "../room/leaving"
import { AddMenu, type Source } from "./AddMenu"
import { shellIn } from "./asked"
import { AttachedFile } from "./AttachedFile"
import { attach, MOST_BYTES, PICTURE_TYPES, sizeOf, weightOf, type Attachment } from "./attachments"
import type { OnConfigure } from "./choices"
import { askedAfresh, commandsIn, withCommand } from "./commands"
import { ComposerSettings, ConfigBar, type ConfigBarProps } from "./ConfigBar"
import {
  apartFrom,
  erasedAt,
  farIn,
  keptOut,
  MentionIconContext,
  mentionsIn,
  MentionTintContext,
  PathIcon,
  reuseNames,
} from "./mentions"
import { filmOf } from "./film"
import { looksAs } from "./look"
import { type DrawPoster, isPictured, shownOf, unsentId } from "./pictures"
import { CardPicture } from "./PictureTiles"
import { askedAside } from "./prompt-text"
import type { OtherAgent } from "./SettingSheet"
import { SharedNotes } from "./SharedNotes"
import { getsSmaller } from "./smaller"
import { wordsThatShine } from "./ultracode"
import { haveRead, NOT_SENT, nothingUnsent, promptOf, replaced, sendAll, type Unsent } from "./unsent"
import { useDroppedFiles } from "./use-dropped-files"
import { useRecall } from "./use-recall"
import { type Mentions, useSuggestions } from "./use-suggestions"

export type AgentComposerProps = {
  /** The agent's name. */
  agent: string
  state: SessionState
  /**
   * Where what is not sent is kept, and how it changes, so that it is still there when the page comes back.
   * The change may come after the page is gone. Default: in the composer, and gone with it.
   */
  unsent?: [Unsent, (change: (now: Unsent) => Unsent) => void] | undefined
  /** Its first prompt starts the session: the words stay until this page goes. Who keeps `unsent` then drops it. */
  first?: boolean | undefined
  /** A turn is running: what is sent waits, in the transcript, until the agent reads it. */
  running?: boolean | undefined
  /** Rejected when it did not arrive: then the words come back. */
  onSend: (prompt: PromptContent[]) => Promise<unknown>
  /**
   * Takes what is asked with `/btw`, which has nothing to do with the turn that runs. Without a question the prompt is
   * empty. Rejected as `onSend`. Without this there is no such command.
   */
  onAside?: ((prompt: PromptContent[]) => Promise<unknown>) | undefined
  /**
   * Takes `/clear`, with the words behind it: a session cannot lose its context, so another one has to begin. Without
   * this the agent gets it.
   */
  onAfresh?: ((words: string) => void) | undefined
  /**
   * Runs what is written after a `!` in the chat's folder, and gives the agent what it printed. Done when it is over,
   * rejected as `onSend`. `onStop` ends it too. Without this the agent gets the words.
   */
  onShell?: ((command: string) => Promise<unknown>) | undefined
  /** What was asked before, the newest at the end, for the arrows: asked for anew each time they begin. */
  onRecall?: (() => Promise<string[]>) | undefined
  /** What can be named with an @. */
  mentions?: Mentions | undefined
  /** Asks when to send what is in the composer. */
  onLater?: (() => void) | undefined
  /** Only stops: what waits stays. */
  onStop?: (() => void) | undefined
  /** Has the agent read at once what waits, and stops the turn for it. */
  onSendNow?: (() => void) | undefined
  /** Escape: what is written here has another place, which the person leaves. */
  onLeave?: (() => void) | undefined
  /** Takes back what waits. */
  onTakeBack?: (() => void) | undefined
  onConfigure: OnConfigure
  /** The agent should not hear what this App says. */
  onForget?: ((appId: string) => void) | undefined
  /** Shows the files of the chat's folder, for the person to choose what goes along. */
  onFolder?: (() => void) | undefined
  /** Without it nothing is known of what fills the context: no prompt was sent yet. */
  context?: ConfigBarProps["context"] | undefined
  /** Where the agent's settings are: in a line under it, or only the model in the composer itself, as on a phone. */
  settings?: "under" | "inside"
  /** In place of "Ask" and the agent's name, while nothing is written. */
  placeholder?: string | undefined
  /** Which agent the chat has, where it can have another: on a phone the + and the model offer that. */
  other?: OtherAgent | undefined
  /** At the end of the line under it, before how full the context is: such as what chooses another agent. */
  end?: ReactNode
  /** A picture that is not sent was pressed, by its id in `unsentPicturesOf`. */
  onPicture?: ((id: string) => void) | undefined
  /** Something else that is not sent was pressed: words, or a video or a sound. Its id is as that of a picture. */
  onOpen?: ((id: string, as: "text" | "media") => void) | undefined
  /** Draws a picture out of a video on the chat's computer. Keep it the same function. */
  drawPoster?: DrawPoster | undefined
}

const notKnown = { details: null }
const ASIDE: Command = { name: "btw", description: "Ask in a side chat, without disturbing the work" }
const AFRESH: Command = { name: "clear", description: "Start afresh in a new chat, and keep this one" }

// Out here: React Compiler skips a component that writes to what a hook gave.
function setLeaving(room: NonNullable<ReturnType<typeof useChatRoom>>, from: Leaving | undefined) {
  room.leaving.current = from
}

/** The composer of an agent's session: files and skills behind the +, its commands after a slash, its settings. */
export function AgentComposer({
  agent,
  state,
  unsent,
  first = false,
  running = false,
  onSend,
  onAside,
  onAfresh,
  onShell,
  onRecall,
  mentions,
  onLater,
  onStop,
  onSendNow,
  onLeave,
  onTakeBack,
  onConfigure,
  onForget,
  onFolder,
  context = notKnown,
  settings = "under",
  placeholder = `Ask ${agent}`,
  other,
  end,
  onPicture,
  onOpen,
  drawPoster,
}: AgentComposerProps) {
  const own = useState(nothingUnsent)
  const [{ text, attached, named = [], starting, reading, sending }, change] = unsent ?? own
  /** What the words ask on the side, if they do. */
  const asideIn = (words: string) => (onAside ? askedAside(words) : undefined)
  const indexNames = useMemo(() => reuseNames(), [])
  const nameable = mentions
    ? [...mentions.offered, ...mentions.chats, ...mentions.apps, ...(mentions.models ?? [])]
    : []
  // A side chat has nothing of the other computers.
  const isNear = ({ far }: { far?: unknown }) => far === undefined
  const isAside = asideIn(text) !== undefined
  const offered = isAside ? nameable.filter(isNear) : nameable
  const setText = (words: string) =>
    change((now) =>
      now.starting ? now : { ...now, text: words, named: farIn(indexNames, words, nameable, now.named) },
    )
  const room = useChatRoom()
  const box = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const hasAside = onAside !== undefined
  const hasAfresh = onAfresh !== undefined
  const commands = useMemo(() => {
    const own = hasAside ? [ASIDE, ...state.commands.filter(({ name }) => name !== ASIDE.name)] : state.commands
    return hasAfresh && !own.some(({ name }) => name === AFRESH.name) ? [...own, AFRESH] : own
  }, [hasAside, hasAfresh, state.commands])
  const [caret, setCaret] = useState(0)
  /** Where it goes once the field has the words that were put there. */
  const nextCaret = useRef<number>(undefined)
  const field = () => box.current?.querySelector("textarea")
  useLayoutEffect(() => {
    const at = nextCaret.current
    const editor = field()
    if (at === undefined || !editor) return
    nextCaret.current = undefined
    editor.setSelectionRange(at, at)
    // The browser only brings the caret into view for a key.
    if (at === editor.value.length) editor.scrollTop = editor.scrollHeight
  })
  const put = (words: string, at: number) => {
    if (starting) return
    setText(words)
    setCaret(at)
    nextCaret.current = at
  }
  const replace = (from: number, to: number, words: string) =>
    put(text.slice(0, from) + words + text.slice(to), from + words.length)
  const menu = useSuggestions({
    ...{ text, caret, commands, named: state.commands, onTake: replace },
    mentions: mentions && {
      ...mentions,
      ...(isAside && { offered: mentions.offered.filter(isNear), apps: mentions.apps.filter(isNear) }),
    },
  })
  const iconOf = use(MentionIconContext)
  const tintOf = use(MentionTintContext)
  // Its tab was closed, or its computer is away.
  const noted = named.map((far) => ({ name: far.name, icon: iconOf(far, 20), tint: tintOf(far), far }))
  const found = mentionsIn(text, noted.length ? [...nameable, ...noted] : nameable, indexNames).filter(
    ({ known }) => !isAside || !known || isNear(known),
  )
  const inWords = apartFrom(found, commandsIn(text, commands, state.commands))
  const names = found.map(({ from, to, known: one, path }) => ({
    ...{ from, to },
    icon: one ? one.icon : <PathIcon path={path} size={20} />,
    tint: one?.tint,
  }))
  const marks: ComponentProps<typeof Composer>["marks"] = [...names, ...inWords]
  const recall = useRecall(onRecall, (words) => {
    menu.close(words)
    put(words, words.length)
  })
  const selected = useRef<{ words: string; start: number; end: number }>(undefined)
  /** A name is one thing to the caret too: it does not stop inside, where the next key would take the name apart. */
  const onCaretChange = (editor: HTMLTextAreaElement) => {
    const { value: words, selectionStart, selectionEnd, selectionDirection } = editor
    const now = { words, start: selectionStart, end: selectionEnd }
    let { start, end } = now
    // Not before the names are those of these words: the field says it again once they are.
    if (shell === undefined && words === text) {
      ;({ start, end } = keptOut(marks, now, selected.current))
      if (start !== selectionStart || end !== selectionEnd) editor.setSelectionRange(start, end, selectionDirection)
    }
    selected.current = { words, start, end }
    setCaret(end)
  }
  /** From the menu of the +: where the caret was. */
  const mention = (name: string) => {
    const editor = field()
    const selectionStart = editor?.selectionStart ?? text.length
    const selectionEnd = editor?.selectionEnd ?? text.length
    const gap = /\S$/.test(text.slice(0, selectionStart)) ? " " : ""
    // The sign alone opens the list.
    replace(selectionStart, selectionEnd, `${gap}@${name && `${name} `}`)
  }
  /** Those of the person's commands that run now. */
  const [shells, setShells] = useState<{ command: string }[]>([])
  const shell = onShell && shellIn(text)

  const afreshIn = (words: string) => (onAfresh ? askedAfresh(words, state.commands) : undefined)
  /** Not for the turn that runs, nor for a later one. */
  const isApart = asideIn(text) !== undefined || afreshIn(text) !== undefined || shell !== undefined

  const tooMuch = () =>
    void toast.error("Too much for one message", {
      sticker: "doc",
      detail: `It takes up to ${sizeOf(MOST_BYTES)} of files`,
    })

  const add = async (files: File[]) => {
    // It would not go with the words that are on their way, and be gone with them.
    if (starting) return
    let bytes = weightOf(attached)
    // Before they are read: one may be larger than the memory. How much a photo is, is known once it was made smaller.
    if (files.reduce((sum, file) => sum + (getsSmaller(file) ? 0 : file.size), bytes) > MOST_BYTES) return tooMuch()
    const all = files.map((file) => {
      const { promise: givenUp, resolve } = Promise.withResolvers<undefined>()
      const task = {
        file,
        givenUp,
        cancelled: false,
        one: {
          name: file.name,
          giveUp: () => {
            task.cancelled = true
            resolve(undefined)
          },
        },
      }
      return task
    })
    const batch: Unsent["reading"] = all.map(({ one }) => one)
    change((now) => ({ ...now, reading: [...now.reading, ...batch] }))
    let isBroken = false
    // One by one, as a phone has no room for ten photos at once, and each is there as soon as it can be.
    for (const { file, givenUp, one, cancelled } of all) {
      // A race would still start decoding a photo that was cancelled while it waited.
      if (cancelled) continue
      const read = await Promise.race([givenUp, attach(file)]).catch(() => {
        isBroken = true
      })
      bytes += weightOf(read ?? [])
      if (bytes > MOST_BYTES) {
        const stopped = new Set(batch)
        change((now) => {
          const reading = now.reading.filter((other) => !stopped.has(other))
          return reading.length === now.reading.length ? now : { ...now, reading }
        })
        return tooMuch()
      }
      change((now) => haveRead(now, one, read ?? []))
    }
    if (isBroken) toast.error("A file could not be read", { sticker: "doc" })
  }

  /** Within the press, or the browser does not open what the system has for it. */
  const choose = (source: Source) => {
    if (source === "folder") return onFolder?.()
    const input = picker.current!
    const camera = source === "camera"
    input.accept = camera ? "image/*" : source === "photos" ? PICTURE_TYPES.join() : ""
    input.multiple = !camera
    input.toggleAttribute("capture", camera)
    // Not a listener of React: the page may be in another layout by the time they are chosen, and this field in none.
    input.onchange = () => {
      asked.delete(input)
      void add([...(input.files ?? [])])
      input.value = ""
    }
    asked.add(input)
    input.click()
  }

  const dropping = useDroppedFiles(box, (files) => {
    void add(files)
    // What is said about them comes next.
    box.current?.querySelector("textarea")?.focus()
  })

  const send = async (words: string) => {
    const afresh = afreshIn(words)
    if (afresh !== undefined) {
      // Files stay: they were for this chat.
      setText("")
      return onAfresh?.(afresh)
    }
    const command = shellIn(words)
    if (onShell && command !== undefined) {
      const one = { command }
      setShells((now) => [...now, one])
      setText("")
      try {
        await onShell(command)
      } catch (error) {
        change((now) => ({ ...now, text: [words, now.text].filter(Boolean).join("\n") }))
        toast.error(error instanceof Error ? error.message : String(error))
      }
      return setShells((now) => now.filter((other) => other !== one))
    }
    const aside = asideIn(words)
    const to = aside === undefined || !onAside ? onSend : onAside
    const sent = { attached, named: farIn(indexNames, words, nameable, named) }
    const prompt = promptOf({ ...sent, text: aside ?? words })
    if (room && box.current) setLeaving(room, aside === undefined ? leavingFrom(box.current) : undefined)
    try {
      if (!first) return await sendAll(change, { ...sent, text: words }, () => to(prompt))
      change((now) => ({ ...now, starting: true }))
      await to(prompt)
    } catch (error) {
      if (first) change((now) => ({ ...now, starting: false }))
      if (error !== NOT_SENT) toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  // What is still being read would stay behind.
  const canSend =
    shell === undefined ? reading.length === 0 && (text.trim() !== "" || attached.length > 0) : shell !== ""
  const waits = state.queue.length > 0
  const canStop = running || shells.length > 0
  // It is for after the last answer. What was just sent is in the talk before the node says that the agent works.
  const offers = !running && !starting && !waits && sending.length === 0 && attached.length === 0

  /**
   * The keys of Claude Code: up takes back what waits, or else brings back what was asked before; Escape stops, Enter with
   * Ctrl sends at once, also what waits. Ctrl+J is a new line, as is Enter after a backslash.
   */
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { key, nativeEvent } = event
    // 229: a key for the input method, which Safari reports when it has ended.
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    menu.onKeyDown(event)
    if (event.defaultPrevented) return
    const withControl = event.ctrlKey || event.metaKey
    const { selectionStart: from, selectionEnd: to } = event.currentTarget
    const erased = shell === undefined && !withControl && from === to ? erasedAt(marks, from, key) : undefined
    if (erased) {
      event.preventDefault()
      event.currentTarget.setSelectionRange(erased.from, erased.to)
      // The only way to change a field that the browser can undo.
      document.execCommand("delete")
      return
    }
    if (key === "ArrowUp" || key === "ArrowDown") {
      const takesBack = key === "ArrowUp" && waits && !withControl && !event.shiftKey && !event.altKey
      if (!takesBack || !isAtTop(event.currentTarget)) return recall(event)
      onTakeBack?.()
    } else if (key === "j" && event.ctrlKey && !event.metaKey) replace(from, to, "\n")
    else if (key === "Enter" && !withControl && !event.shiftKey && from === to && text[from - 1] === "\\")
      replace(from - 1, to, "\n")
    else if (key === "Escape" && onLeave) onLeave()
    else if (key === "Escape" && canStop) onStop?.()
    else if (key === "Enter" && withControl && !starting && (running ? waits || canSend : waits && !canSend)) {
      // Both in one go: the turn that is stopped is the one that runs now.
      if (canSend) void send(text.trim())
      if (!isApart) onSendNow?.()
    } else return
    event.preventDefault()
  }

  const hasCards = attached.length + reading.length + shells.length > 0
  // Nothing at all where there is nothing: with something above its words the composer has another shape.
  const isTopped = hasCards || state.notes.length > 0

  return (
    <div ref={box} className="mx-auto w-full max-w-3xl">
      <div className="relative" data-shell={shell === undefined ? undefined : ""}>
        {menu.list}
        <Composer
          placeholder={placeholder}
          suggestion={offers ? (state.suggestion ?? undefined) : undefined}
          value={text}
          onValueChange={setText}
          shining={wordsThatShine(state.config)}
          marks={shell === undefined ? marks : undefined}
          canSend={canSend}
          onSend={(words) => {
            if (starting) return false
            // Several that did not arrive have come back as one.
            if (weightOf(attached) > MOST_BYTES) {
              tooMuch()
              return false
            }
            void send(words)
          }}
          // Not while the person waits for a file to send it: Send would be Stop under their finger.
          onStop={canStop && reading.length === 0 ? onStop : undefined}
          onKeyDown={onKeyDown}
          onCaretChange={onCaretChange}
          list={menu.open}
          dropping={dropping}
          onPaste={(event) => {
            const files = [...event.clipboardData.files]
            if (files.length === 0) return
            event.preventDefault()
            void add(files)
          }}
          end={
            settings === "inside" && (
              <ComposerSettings state={state} onConfigure={onConfigure} context={context} other={other} />
            )
          }
          add={(button) => (
            <AddMenu
              button={button}
              hasFolder={onFolder !== undefined}
              onSource={choose}
              onLater={canSend && !isApart ? onLater : undefined}
              config={state.config}
              onConfigure={onConfigure}
              other={other}
              commands={state.commands}
              starting={state.starting}
              text={text}
              onCommand={(name) => setText(withCommand(text, name, commands))}
              mentions={mentions && offered}
              onMention={mention}
              editor={field}
            />
          )}
          top={
            isTopped && (
              <>
                <SharedNotes notes={state.notes} onForget={onForget} />
                {hasCards && (
                  <AttachmentCards
                    shells={shells}
                    attached={attached}
                    reading={reading}
                    change={change}
                    onPicture={onPicture}
                    onOpen={onOpen}
                    drawPoster={drawPoster}
                  />
                )}
              </>
            )
          }
        />
      </div>
      <input ref={picker} type="file" hidden />
      {settings === "under" && <ConfigBar state={state} onConfigure={onConfigure} context={context} end={end} />}
    </div>
  )
}

/** Those that wait for files: nothing else may hold one by the time they come. */
const asked = new Set<HTMLInputElement>()

/** Whether the caret can go no further up: it is before the words, or they are one line. */
function isAtTop(field: HTMLTextAreaElement): boolean {
  if (field.selectionStart !== field.selectionEnd) return false
  const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(field)
  const [line = 0, above = 0, below = 0] = [lineHeight, paddingTop, paddingBottom].map(Number.parseFloat)
  return field.selectionStart === 0 || field.scrollHeight - above - below < 2 * line
}

type CardActions = Pick<AgentComposerProps, "onOpen" | "onPicture" | "drawPoster"> & {
  change: NonNullable<AgentComposerProps["unsent"]>[1]
}

/** Typing leaves these alone. When another file finishes reading, only its card changes. */
const AttachmentCards = memo(function AttachmentCards({
  attached,
  reading,
  shells,
  ...actions
}: Pick<Unsent, "attached" | "reading"> & CardActions & { shells: { command: string }[] }) {
  const pending = new Set(reading.map(({ to }) => to))
  return (
    // 8px from the capsule's edge, so a corner of 14px runs along its 22px.
    <div className="flex flex-wrap gap-2 p-1 pb-2">
      {shells.map(({ command }, i) => (
        <AttachedFile
          key={i}
          name={command}
          detail="Running"
          sticker="terminal"
          className="h-14 max-w-56 rounded-lg border pr-3 pl-2.5"
        />
      ))}
      {attached.map((one, i) => (
        <AttachmentCard key={i} one={one} i={i} isReading={pending.has(one)} {...actions} />
      ))}
      {reading.map((one, i) =>
        one.to ? null : (
          <div key={i} className="relative grid size-14 place-items-center rounded-lg border bg-muted">
            <Spinner aria-label={`Reading ${one.name}`} />
            <button
              type="button"
              data-slot="composer-remove"
              aria-label={`Leave out ${one.name}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                one.giveUp()
                actions.change((now) => haveRead(now, one))
              }}
            >
              <XIcon className="size-3" />
            </button>
          </div>
        ),
      )}
    </div>
  )
})

const AttachmentCard = memo(function AttachmentCard({
  one,
  i,
  isReading,
  onOpen,
  onPicture,
  drawPoster,
  change,
}: CardActions & { one: Attachment; i: number; isReading: boolean }) {
  const { content } = one
  const film = filmOf(content)
  const poster = film ? (
    <img src={film.src} alt="" />
  ) : content.type === "path" && isVideo(content.path) ? (
    drawPoster?.({ path: content.path, name: one.name })
  ) : undefined
  return (
    <div data-attached={i} className="relative max-w-full min-w-0">
      {one.content.type === "image" ? (
        <button
          type="button"
          data-picture={unsentId(i)}
          aria-label={`Open ${one.name}`}
          className="block rounded-lg outline-none"
          onClick={() => onPicture?.(unsentId(i))}
        >
          <img
            src={shownOf(one.content).src}
            alt={one.name}
            // Dragged and let go, it would be there twice.
            draggable={false}
            className="block size-14 rounded-lg border object-cover"
          />
        </button>
      ) : one.pictures?.[0] ? (
        <div data-slot="composer-pictured">
          <CardPicture id={unsentId(i)} image={one.pictures[0]} onOpen={onPicture} />
          <FileCard
            one={one}
            onOpen={onOpen && ((as) => onOpen(unsentId(i), as))}
            detail={isReading ? "Reading its text…" : one.detail}
            sticker={null}
            className="pr-6 pl-2.5"
          />
        </div>
      ) : poster ? (
        <FileCard
          one={one}
          onOpen={onOpen && ((as) => onOpen(unsentId(i), as))}
          sticker={null}
          before={
            <span data-slot="card-video">
              {poster}
              <PlayIcon data-play="" />
            </span>
          }
          className="min-w-0 pr-6 pl-2.5"
        />
      ) : (
        <FileCard
          one={one}
          onPicture={onPicture && (() => onPicture(unsentId(i)))}
          onOpen={onOpen && ((as) => onOpen(unsentId(i), as))}
          detail={one.detail}
          sticker={one.sticker}
          className="h-14 max-w-56 rounded-lg border pr-6 pl-2.5"
        />
      )}
      <button
        type="button"
        data-slot="composer-remove"
        aria-label={`Remove ${one.name}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => change((now) => replaced(now, one))}
      >
        <XIcon className="size-3" />
      </button>
    </div>
  )
})

type FileCardProps = Pick<ComponentProps<typeof AttachedFile>, "detail" | "sticker" | "className"> & {
  one: Attachment
  onPicture?: (() => void) | undefined
  onOpen: ((as: "text" | "media") => void) | undefined
  /** Stands at its head. */
  before?: ReactNode
}

const isVideo = (path: string) => mediaType(path)?.startsWith("video/") === true

/** A file that goes along. A press opens it where there is something to see, to read or to play. */
function FileCard({ one, onPicture, onOpen, before, ...look }: FileCardProps) {
  const { name, size, content } = one
  const card = <AttachedFile name={name} {...(content.type === "path" ? { path: content.path } : { size })} {...look} />
  const file = before ? (
    <div data-slot="composer-pictured">
      {before}
      {card}
    </div>
  ) : (
    card
  )
  const as = looksAs(one)
  const open = onPicture && isPictured(one) ? onPicture : onOpen && as && (() => onOpen(as))
  if (!open) return file
  return (
    <button
      type="button"
      aria-label={`${as === "media" ? "Play" : "Open"} ${name}`}
      className="block max-w-full min-w-0 rounded-lg text-left outline-none"
      onClick={open}
    >
      {file}
    </button>
  )
}
