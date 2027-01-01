import type { MainTerminal, Session } from "@veynode/protocol"
import { usePage, useOfStack } from "@veynode/navigation/react"
import { Button, Notice, SelectionBar, Spinner, toast } from "@veynode/ui"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react"
import { type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react"

import { Disconnected } from "../../../data/link"
import { useNode, usePlace } from "../../../data/node"
import { unsent } from "../../../data/unsent"
import { isGlobal, useAppNavigator } from "../../../navigation"
import { Empty } from "../../../shell/Page"
import { ConnectionLine } from "../../../shell/ConnectionLine"
import { areKeysComing, hasMouse, isSteppingTabs } from "../../../shell/keys-free"
import { newsOf } from "../../../shell/reach"
import { useTerminalTheme } from "../../../shell/editor-theme"
import { terminalLook } from "../../../shell/terminal-look"
import { useIsVisible } from "../../../shell/use-visible"
import type { Terminal } from "../../../data/terminals"
import { FarContext, useChatBeside } from "../far"
import { paramOf } from "../tab-menu"
import { useTalk } from "../use-talk"
import { openOutside, useOpenLink } from "../links"
import type { Screen, Selected } from "./screen"

/** The screens there are already. One of them is there again at once, without a frame that is empty. */
const screens = new WeakMap<Terminal, Screen>()

/** Under another page it goes on for so long, so that there is a picture when that one is swiped away. */
const COVERED_MS = 1000
/** And so long while the browser shows another tab, or the phone another app: as long as a chat's log. */
const HIDDEN_MS = 5000

type TerminalTabProps = {
  session: Session
  tab: MainTerminal & { title?: string }
  /** It is in no tab: the session is this terminal. */
  main?: boolean
}

/** A shell in the session's folder. It runs on the node, and goes on when nobody looks at it. */
const loadScreen = async (terminal: Terminal) => (await import("./screen")).screenOf(terminal)

export function TerminalTab({ session, tab, main = false }: TerminalTabProps) {
  const navigator = useAppNavigator()
  const place = useRef<HTMLDivElement>(null)
  const [control, setControl] = useState(false)
  const [selected, setSelected] = useState<Selected>()
  const talk = useTalk()
  const chat = useChatBeside(session)
  const named = useContext(FarContext)?.tab ?? tab.id
  const openLink = useOpenLink(session.id)
  const [error, setError] = useState<string>()
  const at = usePlace(session.id)
  const { node: there, view } = at
  const online = view.status === "online"
  const terminal = there.terminals.get(session.id, tab.id)
  const [screen, setScreen] = useState(() => screens.get(terminal))
  // On a phone the bench covers a session that is a terminal. A page built under a pressed link is not in front either,
  // but not in the stack yet.
  const { entry, active } = usePage()
  const isCovered = useOfStack(({ stack }) => stack.includes(entry)) && !active
  const isInGlobal = isGlobal(entry)
  // The other computers' look like this one's.
  const config = useNode().config.terminal
  // Before the browser moves what is scrolled in it.
  const { theme, isComing } = useTerminalTheme()
  useLayoutEffect(() => screen?.themeChanged(), [screen, config, theme])

  useLayoutEffect(() => {
    const { transition, search } = navigator.getState()
    const { kind, from } = transition
    const inFront = new URLSearchParams(search).get("tab")
    // The bench that is open beside the next session too is not what the person went there for. Nor is one that is
    // only there in another pane.
    const asked =
      (main || isInGlobal || kind === "initial" || from.some(({ params }) => params.sessionId === chat.id)) &&
      (inFront === null || inFront === (isInGlobal ? paramOf(session.id, tab.id) : named))
    let left = false
    let shown: Screen | undefined
    const show = async () => {
      const one = screens.get(terminal) ?? (await loadScreen(terminal))
      if (left) return
      screens.set(terminal, one)
      shown = one
      const opened = one.attach(place.current!, setControl, setSelected)
      setScreen(one)
      await opened
      if (!left && asked && wantsKeys()) one.focus()
    }
    show().catch((reason: Error) => left || setError(reason.message))
    return () => {
      left = true
      if (shown) shown.detach()
      // Left before it was there: it counts among the few that are kept, too.
      else terminal.leave()
    }
  }, [navigator, session.id, chat.id, tab.id, named, terminal, main, isInGlobal])

  // Nobody sees it. One that is covered stays so when the page is seen again.
  const isVisible = useIsVisible()
  const pausesAfter = isCovered ? COVERED_MS : isVisible ? undefined : HIDDEN_MS
  useEffect(() => {
    if (!screen || pausesAfter === undefined) return
    const timer = setTimeout(() => screen.pause(), pausesAfter)
    return () => {
      clearTimeout(timer)
      screen.resume()
    }
  }, [screen, pausesAfter])

  const restart = () =>
    void terminal.restart().then(
      () => screen?.focus(),
      // Without a connection the button is there again with the next one.
      (reason: Error) => reason instanceof Disconnected || setError(reason.message),
    )

  const add = (from: Screen) => {
    unsent.addSelection(chat.id, { title: tab.title ?? "Terminal", text: from.selectedText })
    from.deselect()
    talk.show()
  }

  const copy = async (from: Screen) => {
    const lines = from.selectedText.trimEnd().split("\n").length
    if (!(await from.copy())) return toast.error("Could not copy")
    if (wantsKeys()) from.focus()
    // Under a finger nobody sees more than that the bar is gone.
    else toast.done("Copied", { sticker: "terminal", detail: lines > 1 ? `${lines} lines` : undefined })
  }

  const open = (url: string, { top, left }: Selected) => {
    const box = place.current!.getBoundingClientRect()
    if (!openLink(url, new DOMRect(box.left + left, box.top + top, 0, 0))) openOutside(url)
  }

  const isReconnecting = at.reach === "reconnecting"
  if (error !== undefined) return <Empty title={error} sticker="terminal" state="failed" />
  return (
    <div
      data-slot="shell"
      {...terminalLook(config, theme)}
      // A tap in it is for the terminal, which has the keyboard.
      data-keyboard-keep=""
      // Not first in other colours. It keeps the focus.
      className={`[container-type:size] flex min-h-0 flex-1 flex-col pb-[var(--stack-inset-bottom,0px)] ${isComing ? "opacity-0" : ""}`}
    >
      <div ref={place} data-takes-keys="" className="relative min-h-0 flex-1 overflow-clip">
        {!screen && <Spinner className="absolute inset-0 m-auto" />}
        {screen && selected && (
          <SelectionBar
            at={selected}
            onCopy={() => void copy(screen)}
            onOpen={selected.address === undefined ? undefined : () => open(selected.address!, selected)}
            // A mouse has two and three clicks for it.
            onMore={selected.isAll || !matchMedia("(pointer: coarse)").matches ? undefined : () => screen.selectMore()}
            // A session that is a terminal has nobody to tell.
            onAdd={chat.agent === undefined ? undefined : () => add(screen)}
          />
        )}
        {/* Over it, as on a desktop: the terminal would get other rows for a moment. */}
        {isReconnecting && !tab.ended && (
          <p
            role="status"
            className="pointer-events-none absolute inset-0 m-auto flex size-fit max-w-[calc(100%-24px)] animate-in items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-xs text-white fade-in"
          >
            <Spinner /> <span className="min-w-0 truncate">{newsOf(at)}. What you type now is lost</span>
          </p>
        )}
      </div>
      {talk.mark}
      {tab.ended ? (
        <Notice className="mx-3 mb-2">
          <span className="min-w-0 flex-1">The shell ended right after it started</span>
          <Button size="sm" disabled={!online} onClick={restart}>
            Start again
          </Button>
        </Notice>
      ) : (
        newsOf(at) !== undefined &&
        !isReconnecting && (
          <Notice className="mx-3 mb-2">
            <ConnectionLine place={at} />
            <span className="min-w-0 truncate text-muted-foreground">What you type now is lost</span>
          </Notice>
        )
      )}
      {screen && !tab.ended && <Keys screen={screen} control={control} />}
    </div>
  )
}

/** Typing is the one thing to do here. But on a phone it would bring up the keyboard. */
const wantsKeys = () => hasMouse() && !isSteppingTabs() && !areKeysComing()

type Key = {
  key: string
  name: string
  label: ReactNode
  held?: { ctrlKey?: boolean; shiftKey?: boolean }
}

/** The ones used most come first: a phone shows eight, and the others as the row is scrolled. */
const KEYS: Key[] = [
  { key: "Escape", name: "Escape", label: "Esc" },
  { key: "Tab", name: "Tab", label: "Tab" },
  { key: "Control", name: "Control", label: "Ctrl" },
  { key: "c", name: "Control C", label: "^C", held: { ctrlKey: true } },
  { key: "ArrowLeft", name: "Left", label: <ArrowLeft /> },
  { key: "ArrowUp", name: "Up", label: <ArrowUp /> },
  { key: "ArrowDown", name: "Down", label: <ArrowDown /> },
  { key: "ArrowRight", name: "Right", label: <ArrowRight /> },
  // Agents change their mode with it.
  { key: "Tab", name: "Shift Tab", label: "⇧Tab", held: { shiftKey: true } },
  { key: "Paste", name: "Paste", label: "Paste" },
  { key: "/", name: "Slash", label: "/" },
  { key: "-", name: "Dash", label: "-" },
  { key: "|", name: "Pipe", label: "|" },
  { key: "~", name: "Tilde", label: "~" },
]

/** The keys a phone's keyboard does not have, or has a few taps away. */
function Keys({ screen, control }: { screen: Screen; control: boolean }) {
  const press = ({ key, held }: Key) => {
    if (key === "Control") screen.holdControl(!control)
    // Refused: the person did not tap the "Paste" that iOS asks with.
    else if (key === "Paste") screen.paste().catch(() => {})
    else screen.press(key, key.length > 1 ? key : "", held)
  }
  return (
    <div
      role="group"
      aria-label="Keys"
      // With the keyboard up Safari takes the taps on the lowest 18px of the page as well, for its address, and puts the
      // keyboard away. So it moves by less than the lines above it, which must not show through it: the keyboard's
      // controller would not leave the move to the browser then. Where that leaves a line or two, they are the terminal's.
      // Those that go on past an edge fade into it: the row goes on there.
      className="no-scrollbar [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] [@container(max-height:6rem)]:hidden! hidden bg-(--term-bg) flex-none gap-1.5 overflow-x-auto overscroll-x-contain px-3 max-md:pr-[max(12px,var(--stack-inset-right,0px))] max-md:pl-[max(12px,var(--stack-inset-left,0px))] pt-1 pb-2 in-data-keyboard:pb-5 pointer-coarse:flex"
    >
      {/* A page that did not come over HTTPS has no clipboard. */}
      {KEYS.filter(({ key }) => key !== "Paste" || isSecureContext).map((one) => {
        const held = one.key === "Control" ? control : undefined
        return (
          <Button
            key={one.name}
            variant={held ? "default" : "secondary"}
            className="min-w-10 grow px-2 [--control:40px]"
            aria-label={one.name}
            aria-pressed={held}
            // The terminal keeps the keyboard. Not on pointerdown: then WebKit has no click after a touch.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => press(one)}
          >
            {one.label}
          </Button>
        )
      })}
    </div>
  )
}
