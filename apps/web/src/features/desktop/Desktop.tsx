import { useMutation, useQuery } from "@tanstack/react-query"
import { usePage } from "@veynode/navigation/react"
import { CLIPBOARD_SINCE, type DesktopShown, LONGEST_COPY } from "@veynode/protocol"
import { Button, Notice, Picker, Spinner, toast } from "@veynode/ui"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import {
  CameraIcon,
  ChevronLeft,
  ChevronRight,
  CircleQuestionMarkIcon,
  ClipboardIcon,
  CommandIcon,
  LayoutGridIcon,
  MaximizeIcon,
  MinimizeIcon,
  MonitorIcon,
  MousePointer2Icon,
} from "lucide-react"
import {
  type CSSProperties,
  Fragment,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

import { HOSTED } from "../../data/hosted"
import { type Place, placeKey } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { allowComputerUse, computerUseQuery, computerUsers, useStopComputerUse } from "../../shell/computer-use"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { areKeysFree, hasMouse } from "../../shell/keys-free"
import { showKeyboard } from "../../shell/soft-keyboard"
import { microphoneQuery } from "../../shell/microphone"
import { NotConnected } from "../../shell/NotConnected"
import { Empty, TitleBar } from "../../shell/Page"
import { LeaveHint, MouseHint, SlideHint, TouchHint, WayHint, ZoomHint } from "../../shell/pad/hints"
import { Pointer, type Shape } from "../../shell/pad/Pointer"
import { ScrollStick } from "../../shell/pad/ScrollStick"
import { TouchKeys, touchKeysOf } from "../../shell/pad/TouchKeys"
import { TouchPad } from "../../shell/pad/TouchPad"
import { tabletPadAtom, useTablet } from "../../shell/pad/use-tablet"
import { useView } from "../../shell/pad/use-view"
import { NEARLY, seenOf, type Size, type View, wholeScale } from "../../shell/pad/view"
import { newsOf, useWayBack } from "../../shell/reach"
import { isMac, written } from "../../shell/shortcuts"
import { useFullScreen } from "../../shell/use-full-screen"
import { useIsVisible } from "../../shell/use-visible"
import { addScreen } from "./add-screen"
import { useAwake } from "./awake"
import { useWork } from "./Choice"
import { FullScreenBar } from "./FullScreenBar"
import { NewerCopy } from "./newer-copy"
import { cssOf, shapeOf } from "./pointer-shape"
import { pinchesAtom, sharesClipboardAtom, swapsControlAtom } from "./preferences"
import { type DesktopScreen, openScreen } from "./screen"
import { isSameComputer } from "../../shell/same-computer"
import { SoundPanel } from "./SoundPanel"
import {
  type ChatBeside,
  codesOf,
  openDesktopAtom,
  type OpenDesktop,
  pressKeys,
  recentShortcutsAtom,
  SPACES,
} from "./shortcuts"
import { type Stream, useHands } from "./use-hands"
import { useFiles } from "./use-files"
import { useMagnifier } from "./use-magnifier"
import { useSound } from "./use-sound"
import type { Audio } from "./wire"

/** The display that was chosen on each computer, as long as the app is open. */
const chosen = new Map<string | undefined, string>()
/** Whether this page is on a computer's own screen, as long as the app is open. False too once the person wants to see it. */
const mirrors = new Map<string | undefined, boolean>()

// Out here: React Compiler skips a component that throws inside its own `try`.
async function copyThere(screen: DesktopScreen | undefined, text: string) {
  if (text.length > LONGEST_COPY) throw new Error("This text is too long to send")
  if (!screen) throw new Error("No desktop is open")
  await screen.clipboard(text)
}

/** Buttons on one ground. One that is on has its own. */
const GROUP = "flex w-fit rounded-lg bg-muted [&>:not([data-on])]:bg-transparent"

/** Of `SPACES`. */
const SPACE_ICONS = [<ChevronLeft key="left" />, <LayoutGridIcon key="all" />, <ChevronRight key="right" />]

// A component: React Compiler skips one that hands a function with a ref in it to another function while it renders.
function Tool({
  label,
  icon,
  onClick,
  disabled = false,
}: {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      variant="secondary"
      size="icon"
      className="flex-none [--control:40px]"
      aria-label={label}
      title={label}
      disabled={disabled}
      // The field keeps the keyboard.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {icon}
    </Button>
  )
}

/**
 * The screen of a computer the person does not sit at. Whoever looks at it controls it, until they look at something else or another page is
 * opened on it. Beside a chat they only watch while its agent works, or it could not use that computer.
 */
export function Desktop({
  place,
  beside,
  chat,
  notice,
  onBack,
}: {
  place: Place
  /** It is in a tab, which has a title and the way back already. */
  beside?: {
    /** Which computer it is, where the tab does not say it. */
    title: string | undefined
    agentWorks: boolean
    /** It came up because the agent used it: control would keep all agents from it, so the person has to want that. */
    onlyWatches: boolean
  }
  /** What takes a picture of the screen along with the next words. A terminal has nobody to tell. */
  chat: Pick<ChatBeside, "id" | "show"> | undefined
  /** Between the title and the screen, which a keyboard does not cover. */
  notice?: ReactNode
  onBack: (() => void) | undefined
}) {
  const { name, node: there } = place
  /** Fingers point at the picture itself, or it is a trackpad: there is none under it. */
  const isTablet = useTablet()
  const [isPad, setPadded] = useAtom(tabletPadAtom)
  /** How often the person has changed that. */
  const [changes, setChanges] = useState(0)
  /** The keys that leave the picture: see `useHands`. */
  const leaving = written("Shift+Esc", isMac())
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const pointer = useRef<HTMLDivElement>(null)
  const screen = useRef<DesktopScreen>(undefined)
  /** Of the picture, in px of its own: the canvas can have fewer. */
  const size = useRef<Size>(null)
  const [pad, setPad] = useState<HTMLDivElement | null>(null)
  /** Of the picture, its width by its height. */
  const [ratio, setRatio] = useState(1.6)
  const online = place.view.status === "online"
  /** By another page. */
  const [taken, setTaken] = useState(false)
  // A page can be there before it is seen, and stays under the next one.
  const isOpen = usePage().active
  const isVisible = useIsVisible()
  const isSeen = isOpen && isVisible
  const agentWorks = beside?.agentWorks === true
  /** The person wants the control all the same, until an agent begins again. */
  const [insists, setInsists] = useState(false)
  const [worked, setWorked] = useState(agentWorks)
  if (worked !== agentWorks) {
    setWorked(agentWorks)
    if (agentWorks) setInsists(false)
  }
  const yields = (agentWorks || beside?.onlyWatches === true) && !insists
  const control = isSeen && !taken && !yields
  /** It only watched, and gets the control once the agent is done, until the person asks for it or looks at it anew. */
  const [waits, setWaits] = useState(false)
  if (yields !== waits && (yields || !isSeen)) setWaits(yields)
  const comesBack = control && waits
  const [display, setDisplay] = useState(() => chosen.get(place.id))
  /** What the computer has said of itself. */
  const [facts, setFacts] = useState<DesktopShown>()
  const system = facts?.system ?? "mac"
  /** What it can do with sound. */
  const [audio, setAudio] = useState<Audio>()
  /** Of the pointer there. */
  const [pointerShape, setPointerShape] = useState<Shape>()
  const [drags, setDrags] = useState(false)
  /** A mouse is on it, as the trackpad of an iPad's keyboard is, and not a finger. */
  const [isMouse, setMouse] = useState(false)
  /** The same, also until the next stream has said it. */
  const [knownAudio, setKnownAudio] = useState(audio)
  if (audio && audio !== knownAudio) setKnownAudio(audio)
  const [shown, setShown] = useState(false)
  /** `paused`: it has ended, and the next one comes. The last picture stays, and all that is around it. */
  const [stream, setStream] = useState<Stream>("opening")
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  /** It would show itself in itself, without end. */
  const [isMirror, setMirror] = useState(() => mirrors.get(place.id) === true)
  // With an error there is no button any more, for the microphone neither.
  const active = control && shown && online && error === undefined
  /** The connection went a moment ago, and is tried again. */
  const isComing = place.reach === "lapse" || place.reach === "reconnecting"
  /** It looks so, also without a connection, and while the page slides away or is under another one: nothing is to jump then. */
  const [looksActive, setLooksActive] = useState(active)
  // Only what was there stays: without a connection nobody knows any more whether an agent works.
  const staysActive = active || (looksActive && control && shown && !online && error === undefined)
  if (isSeen && looksActive !== staysActive) setLooksActive(staysActive)
  const isAway = !online && !isComing
  const wayBack = useWayBack(place)
  /** The person was told that the connection went, which is over with the next picture and not with the connection. */
  const [wasLost, setWasLost] = useState(false)
  const isLost = isAway || place.reach === "reconnecting" || (wasLost && online && stream !== "live")
  if (wasLost !== isLost) setWasLost(isLost)
  const reconnects = shown && !isAway && !taken && (stream === "paused" || isLost)
  const isCut = reconnects || isAway
  /** The canvas and what is around it are on the page. */
  const isDrawn = online || shown
  useAwake(isSeen && online && stream === "live" && !taken && !isMirror && error === undefined)
  const agentUses = computerUsers(place).some((user) => !user.isBlocked)
  const { stop, isStopping } = useStopComputerUse(place)
  const navigator = useAppNavigator()
  const { data: driver } = useQuery(microphoneQuery(place))
  const { onSound, ...sounds } = useSound({
    screen,
    there: knownAudio && { ...knownAudio, microphone: knownAudio.microphone || (driver != null && "device" in driver) },
    active: active && audio !== undefined,
    shows: looksActive,
  })
  const hear = useEffectEvent(onSound)
  const canShare = place.view.protocol >= CLIPBOARD_SINCE
  const shares = useAtomValue(sharesClipboardAtom) && canShare
  const swaps = useAtomValue(swapsControlAtom)
  const recent = useAtomValue(recentShortcutsAtom)
  const pinches = useAtomValue(pinchesAtom)
  const [newer] = useState(() => new NewerCopy())
  /** What was copied there is here too, but only while the person is at work there. */
  const copied = useEffectEvent(async () => {
    newer.copied()
    const hasKeys = () => document.hasFocus() && document.activeElement === field.current
    if (!shares || !hasMouse() || !hasKeys()) return
    try {
      const text = await screen.current?.clipboard()
      if (!text || !hasKeys()) return
      await window.navigator.clipboard.writeText(text)
      newer.same(text)
    } catch {
      // Safari lets a page do that only in a press of a key. The clipboard's own dialog has the text.
    }
  })
  const paste = async (text: string, other: string) => {
    if (newer.isStuck(other)) {
      toast.error("Not pasted", { detail: "Only text can be pasted there" })
      throw new Error("The clipboard here has no text")
    }
    if (!newer.isHere(text)) return
    try {
      await copyThere(screen.current, text)
      newer.same(text)
    } catch (error) {
      toast.error("Not pasted", { detail: error instanceof Error ? error.message : undefined })
      throw error
    }
  }

  const full = useFullScreen(isOpen && shown && error === undefined && !isMirror)

  /** The canvas is as large as the frame, with the whole picture in the middle. */
  const show = (box: Size, view: View | undefined) => {
    const [picture, of] = [canvas.current, size.current]
    if (!picture || !of) return
    const whole = wholeScale(box, of)
    // A page that is not seen has no size.
    if (whole > 0) screen.current?.fit(of.width * (view?.scale ?? whole))
    if (!view) return void (picture.style.transform = "")
    const by = view.scale / whole
    const [emptyX, emptyY] = [box.width - of.width * whole, box.height - of.height * whole]
    picture.style.transform = `translate(${view.left - (emptyX / 2) * by}px, ${view.top - (emptyY / 2) * by}px) scale(${by})`
  }
  // The keyboard takes from the trackpad and not from the picture, which has its share of the height there is without it.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const room = { width: 0, height: 0 }
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = el
      if (width === room.width && height <= room.height) return
      Object.assign(room, { width, height })
      el.style.setProperty("--room", `${height}px`)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [error, isDrawn])
  const view = useView({ frame, picture: size, pointer, active: looksActive, free: isTablet, show })
  const magnifier = useMagnifier({ frame, picture: size, on: looksActive && pinches, show })
  const showAnew = useEffectEvent(() => {
    if (magnifier.now()) magnifier.fit()
    else if (frame.current) show(frame.current.getBoundingClientRect(), view.now())
  })
  useEffect(() => {
    if (!frame.current) return
    const observer = new ResizeObserver(() => showAnew())
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [error, isDrawn, isMirror])
  /** The display of the last picture. */
  const pictured = useRef<string>(undefined)
  const lookAnew = useEffectEvent((of: string | undefined) => {
    // How far the person had gone into the other one means nothing here.
    if (pictured.current !== undefined && pictured.current !== of) {
      view.whole()
      magnifier.whole()
    }
    pictured.current = of
  })

  // The engine needs the same permissions, and only says that it could not start.
  const { data: use } = useQuery({ ...computerUseQuery(place), enabled: error !== undefined && online })
  // The engine speaks of a terminal then, but it is Veynode that needs it.
  const allow = useMutation(allowComputerUse)
  const isForbidden = use?.program !== undefined && use.missing.includes("screen_recording")
  const [wasForbidden, setWasForbidden] = useState(false)
  const tryAgain = () => {
    setError(undefined)
    setShown(false)
    setAttempt(attempt + 1)
  }
  if (error !== undefined && isForbidden !== wasForbidden) {
    setWasForbidden(isForbidden)
    // The person has given the permission, and nothing else was in the way.
    if (wasForbidden) tryAgain()
  }

  useEffect(() => {
    // Unseen it would go on in both computers. The last picture stays until the next one.
    if (!online || !isSeen || isMirror || !canvas.current) return
    const picture = canvas.current
    let shows: string | undefined
    const one = openScreen(
      there.desktop,
      picture,
      { control, comesBack, display, far: HOSTED ? place.id : undefined },
      {
        sized: (now) => {
          const before = size.current
          size.current = now
          // Another resolution of the same display.
          if (before && (before.width !== now.width || before.height !== now.height)) view.resized(before)
          showAnew()
        },
        shown: () => {
          setShown(true)
          setStream("live")
          if (size.current) setRatio(size.current.width / size.current.height)
          lookAnew(shows)
        },
        paused: () => setStream("paused"),
        cursor: (cursor) => {
          const shape = shapeOf(cursor)
          setPointerShape(shape)
          if (control) picture.style.cursor = cssOf(shape)
        },
        copied: () => void copied(),
        opened: (there) => {
          shows = there.display
          setFacts(there)
          if (!there.windows || mirrors.has(place.id)) return
          mirrors.set(place.id, false)
          void isSameComputer(there.system, one.windows).then((isSame) => {
            mirrors.set(place.id, isSame)
            setMirror(isSame)
          })
        },
        audio: setAudio,
        sound: hear,
        closed: (end) => {
          if ("error" in end) return setError(end.error)
          setTaken(true)
        },
      },
    )
    screen.current = one
    return () => {
      picture.style.cursor = ""
      setPointerShape(undefined)
      setAudio(undefined)
      setStream("opening")
      one.close()
    }
  }, [there, place.id, online, isSeen, isMirror, control, comesBack, display, attempt])

  const isTab = beside !== undefined
  /** The person has asked for the screen. In a tab the control also comes back by itself, while they do something else. */
  const isAsked = useRef(true)
  // A mouse says where it points, but keys need the field. On a phone that would bring up the keyboard.
  useEffect(() => {
    if (!active) return
    const takesKeys = !isTab || (isAsked.current && areKeysFree())
    isAsked.current = false
    if (takesKeys && hasMouse()) field.current?.focus({ preventScroll: true })
  }, [active, isTab])

  const { onOutside } = useFiles({
    place,
    frame,
    canvas,
    size,
    screen,
    drags: active && facts?.files === true,
    // Before there was the second word, the first one said both.
    takes: active && (facts?.takes ?? facts?.files) === true,
  })
  const { held, hold, press, keepDown, roll } = useHands({
    canvas,
    size,
    pad,
    field,
    active,
    points: isTablet && !isPad,
    holdDrags: isTablet && isPad,
    stream,
    system,
    swaps,
    shares,
    magnifier: { ...magnifier, zooms: pinches },
    onCopy: () => newer.copies(),
    onPaste: paste,
    send: (input) => screen.current?.send(input),
    onOutside,
    isWhole: () => {
      const [box, picture, now] = [frame.current?.getBoundingClientRect(), size.current, view.now()]
      return !box || !picture || !now || now.scale <= wholeScale(box, picture) * NEARLY
    },
    onPoint: view.point,
    onZoom: view.zoom,
    onLook: view.move,
    onMouse: setMouse,
    onPush: view.push,
    onDrag: setDrags,
    onLeave: () => {
      const buttons = [...(root.current?.querySelectorAll("button") ?? [])]
      buttons.find((button) => !button.disabled && button.checkVisibility())?.focus()
    },
  })

  // The shortcuts are a dialog over this page, which only knows what is open.
  const setOpenDesktop = useSetAtom(openDesktopAtom)
  const pressThere = useEffectEvent(press)
  const chatId = chat?.id
  const goToChat = () => {
    // The picture covers it then.
    if (full.on) full.toggle()
    chat?.show()
  }
  const showChat = useEffectEvent(goToChat)
  const viewNow = useEffectEvent(() => magnifier.now() ?? view.now())
  const openChat = useAtomValue(openDesktopAtom)?.chat
  const { busy: isAdding, act: add } = useWork(goToChat)
  const hasWindows = facts?.windows === true
  useEffect(() => {
    if (!active) return
    const opened = () => {
      if (!screen.current) throw new Error("No desktop is open")
      return screen.current
    }
    const own: OpenDesktop = {
      name,
      system,
      sharesClipboard: canShare,
      press: (codes) => pressThere(codes),
      clipboard: async (text) => {
        const now = await opened().clipboard(text)
        // It is the newest there is, though it was not copied there.
        if (text !== undefined) newer.copied()
        return now
      },
      chat:
        chatId === undefined
          ? undefined
          : {
              id: chatId,
              show: () => showChat(),
              picture: async () => {
                const picture = await opened().copy()
                if (!picture) throw new Error("There is no picture yet")
                return picture
              },
              windows: hasWindows ? async () => await opened().windows() : undefined,
              seen: () => {
                const [box, picture] = [frame.current?.getBoundingClientRect(), size.current]
                if (!box || !picture) return undefined
                const { part, place } = seenOf(box, picture, viewNow())
                return { part, place: { ...place, x: box.x + place.x, y: box.y + place.y } }
              },
              capture: async (window) => await opened().capture(window),
            },
    }
    setOpenDesktop(own)
    return () => setOpenDesktop((now) => (now === own ? undefined : now))
  }, [active, name, system, canShare, chatId, hasWindows, setOpenDesktop, newer])

  const bar = (children?: ReactNode) => (
    <>
      {isTab ? (
        // With fingers all of that is under the picture.
        <div className="flex h-10 flex-none items-center pr-1 pl-4 **:data-[slot=button]:[--control:32px] pointer-coarse:hidden">
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{beside.title}</span>
          <div className="mr-2 flex gap-1.5">{children}</div>
        </div>
      ) : (
        <TitleBar title={name} icon={<ComputerIcon place={place} size={24} />} onBack={onBack}>
          <div className="mr-2 flex gap-1.5 max-md:mr-1 pointer-fine:**:data-[slot=button]:[--control:32px]">
            {children}
          </div>
        </TitleBar>
      )}
      {notice}
    </>
  )
  if (error !== undefined)
    return (
      <>
        {bar()}
        <Empty
          title={isForbidden ? "macOS does not let Veynode show this screen yet" : error}
          sticker="monitor"
          state={isForbidden ? undefined : "failed"}
        >
          {/* Only the person at that computer can give them. */}
          {isForbidden && !place.isHere && <p>Someone has to click this at {name}.</p>}
          {isForbidden ? (
            <Button busy={allow.isPending} onClick={() => allow.mutate(place)}>
              {place.isHere ? "Allow" : `Open settings on ${name}`}
            </Button>
          ) : (
            <Button variant="outline" onClick={tryAgain}>
              Try again
            </Button>
          )}
        </Empty>
      </>
    )
  if (isMirror)
    return (
      <>
        {bar()}
        <Empty
          title="You are at this computer"
          detail="Its screen would show itself here, over and over. Open it on another device"
          sticker="monitor"
        >
          {/* Such as another display of it, or a window that is about to be moved there. */}
          <Button
            variant="outline"
            onClick={() => {
              mirrors.set(place.id, false)
              setMirror(false)
            }}
          >
            Show it anyway
          </Button>
        </Empty>
      </>
    )
  if (!isDrawn)
    return (
      <>
        {bar()}
        <NotConnected place={place} />
      </>
    )
  const { displays = [], display: shownDisplay } = facts ?? {}
  const tools = looksActive && (
    <>
      <span className="hidden self-center px-1 text-xs whitespace-nowrap text-muted-foreground group-has-[textarea:focus]/screen:pointer-fine:block">
        {leaving} to leave
      </span>
      <SoundPanel
        {...sounds}
        name={name}
        driver={driver}
        setUp={() => navigator.openOverlay("microphone", { param: placeKey(place) })}
        field={field}
        inBar={full.on}
      />
      {displays.length > 1 && (
        <Picker
          title="Displays"
          button={
            <Button
              variant="secondary"
              size="icon"
              className="flex-none [--control:40px]"
              aria-label="Displays"
              title="Displays"
            />
          }
          choices={displays}
          value={shownDisplay}
          onChoose={(id) => {
            chosen.set(place.id, id)
            setDisplay(id)
            // It may be the one that was chosen before, which was gone for a while.
            setAttempt(attempt + 1)
          }}
          className="w-auto min-w-48"
        >
          <MonitorIcon />
        </Picker>
      )}
      {chat && (
        <Tool
          label="Add a picture to Context"
          icon={<CameraIcon />}
          onClick={() => {
            if (openChat?.id === chat.id) add(() => addScreen(openChat, true))
          }}
          disabled={isAdding || isCut}
        />
      )}
    </>
  )
  // Only with a mouse: the system here keeps those keys and swipes for itself. On a phone a finger slides on the picture.
  const spaces = looksActive && system !== "linux" && (
    <div role="group" aria-label="Spaces" className={`${GROUP} @max-[440px]/desk:hidden`}>
      {SPACES.map((space, i) => {
        const { name } = space
        const keys = space[system]
        return (
          <Fragment key={name}>
            {keys && (
              <Tool label={name} icon={SPACE_ICONS[i]} onClick={() => pressKeys(keys, press)} disabled={isCut} />
            )}
          </Fragment>
        )
      })}
    </div>
  )
  const shortcuts = looksActive && (
    <Tool
      label="Shortcuts"
      icon={<CommandIcon />}
      onClick={() => navigator.openOverlay("desktop-shortcuts")}
      disabled={isCut}
    />
  )
  const guide = (
    <Tool label="How to use" icon={<CircleQuestionMarkIcon />} onClick={() => navigator.openOverlay("desktop-guide")} />
  )
  const clipboard = looksActive && (
    <Tool
      label="Clipboard"
      icon={<ClipboardIcon />}
      onClick={() => navigator.openOverlay("desktop-clipboard")}
      disabled={isCut}
    />
  )
  const toggleFull = () => {
    full.toggle()
    // Where the keys went may be gone with the chat.
    if (active) field.current?.focus({ preventScroll: true })
  }
  // Only with a mouse: a phone gives the picture all it has already.
  const fullScreen = shown && (
    <Tool
      label={full.on ? "Leave full screen" : "Full screen"}
      icon={full.on ? <MinimizeIcon /> : <MaximizeIcon />}
      onClick={toggleFull}
    />
  )
  // Without a connection the picture says so.
  const news = isAway
    ? undefined
    : taken
      ? "Another page took over"
      : agentUses
        ? control
          ? "The agent waits"
          : "An agent uses it"
        : yields
          ? "You only watch while the agent works"
          : undefined
  return (
    <div
      ref={root}
      // A tap on the picture is for the computer, which has the keyboard.
      data-keyboard-keep=""
      // On a phone on its side the rest of the app makes room: see app.css.
      data-remote-screen={full.on ? "full" : ""}
      data-keeps-clear=""
      className={`group/screen @container-[size]/desk relative flex min-h-0 flex-1 flex-col pb-[var(--stack-inset-bottom,0px)] sideways:bg-black sideways:pb-0 ${
        full.on ? "bg-black" : ""
      }`}
    >
      <div className="sideways:hidden low-writing:hidden">
        {full.on ? (
          <>
            {notice}
            <FullScreenBar>
              {spaces}
              {tools}
              {clipboard}
              {shortcuts}
              {fullScreen}
            </FullScreenBar>
          </>
        ) : (
          bar(
            <div className="contents pointer-coarse:hidden">
              {spaces}
              {tools}
              {clipboard}
              {shortcuts}
              {fullScreen}
            </div>,
          )
        )}
      </div>
      <div
        ref={frame}
        data-takes={placeKey(place)}
        className={`relative min-h-0 flex-1 overflow-clip [-webkit-touch-callout:none] select-none pointer-coarse:m-0 portrait:max-md:pointer-coarse:mr-[var(--stack-inset-right,0px)] portrait:max-md:pointer-coarse:ml-[var(--stack-inset-left,0px)] ${full.on ? "" : "mx-3 my-2"} ${
          // The trackpad gets the rest.
          looksActive && !isTablet
            ? "pointer-coarse:aspect-(--picture) pointer-coarse:w-full portrait:max-md:pointer-coarse:w-[calc(100%-var(--stack-inset-left,0px)-var(--stack-inset-right,0px))] pointer-coarse:max-h-[calc(var(--room,100%)*0.6)] pointer-coarse:flex-initial sideways:aspect-auto sideways:max-h-none sideways:flex-1"
            : isTablet
              ? "bg-muted"
              : ""
        }`}
        style={{ "--picture": ratio } as CSSProperties}
      >
        <canvas
          ref={canvas}
          aria-label={`Screen of ${name}`}
          className={`size-full origin-top-left object-contain ${shown ? "" : "invisible"} ${looksActive ? "touch-none" : ""}`}
        />
        {looksActive && <Pointer ref={pointer} shape={pointerShape} drags={drags} isMouse={isMouse} />}
        {looksActive && shown && !isTablet && (system === "linux" ? <ZoomHint /> : <SlideHint />)}
        {looksActive && shown && isTablet && isMouse && <MouseHint />}
        {looksActive && shown && isTablet && !isPad && !isMouse && <TouchHint hasSpaces={system === "mac"} />}
        {looksActive && isTablet && changes > 0 && (
          <WayHint key={changes}>
            {isPad ? "Slide anywhere to move the pointer" : "Tap where you want to click"}
          </WayHint>
        )}
        {looksActive && full.on && <LeaveHint keys={leaving} />}
        {/* In the picture and not outside it: iOS moves the page to where the field is. */}
        <textarea
          ref={field}
          onBlur={() => newer.leaves()}
          data-takes-keys=""
          aria-label={`Keys for ${name}. ${leaving} leaves them for the buttons`}
          tabIndex={active ? 0 : -1}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="pointer-events-none absolute bottom-1/2 left-1/2 size-px resize-none text-base opacity-0"
        />
        {!shown && <Spinner className="absolute inset-0 m-auto sideways:text-white" />}
        {isCut && (
          <div
            role="status"
            className="pointer-events-none absolute inset-0 m-auto flex size-fit animate-in items-center gap-1.5 rounded-full bg-black/65 px-3 text-xs text-white fade-in"
          >
            {reconnects && <Spinner />}
            <span className="py-1">{isAway ? (newsOf(place, true) ?? "Not connected") : "Reconnecting"}</span>
            {isAway && wayBack && (
              <button
                type="button"
                className="pointer-events-auto relative -mr-1 rounded-full px-1.5 py-1 font-medium after:absolute after:-inset-2.5"
                onClick={wayBack.act}
              >
                {wayBack.label}
              </button>
            )}
          </div>
        )}
      </div>
      <Notice
        className={
          news
            ? `mx-3 my-2 sideways:absolute sideways:bottom-1 sideways:left-1/2 sideways:-translate-x-1/2 sideways:shadow-lg ${
                full.on ? "absolute bottom-1 left-1/2 -translate-x-1/2 shadow-lg" : ""
              }`
            : "sr-only"
        }
      >
        <span className="min-w-0 flex-1 truncate">
          {news ?? (isAway ? undefined : control ? "In control" : "Watching")}
        </span>
        {(taken || yields) && online && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              isAsked.current = true
              setTaken(false)
              setWaits(false)
              // What they see is what they want to control, and not the display they had before the agent.
              if (yields && facts?.display !== undefined) setDisplay(facts.display)
              setInsists(true)
            }}
          >
            Control here
          </Button>
        )}
        {agentUses && (
          <Button size="sm" variant="outline" disabled={isStopping} onClick={stop}>
            Stop agent
          </Button>
        )}
      </Notice>
      {looksActive && !isTablet && (
        <div className="hidden flex-none grid-cols-[1fr_auto_1fr] items-center gap-1.5 px-3 pt-2.5 portrait:max-md:pr-[max(12px,var(--stack-inset-right,0px))] portrait:max-md:pl-[max(12px,var(--stack-inset-left,0px))] pointer-coarse:grid sideways:hidden in-data-keyboard:[@container_desk_(max-height:480px)]:hidden">
          <div className={GROUP}>{tools}</div>
          <ScrollStick onScroll={roll} />
          <div className={`${GROUP} justify-self-end`}>
            {clipboard}
            {guide}
            {shortcuts}
          </div>
        </div>
      )}
      {looksActive && !isTablet && <TouchPad ref={setPad} drags={drags} />}
      {looksActive && (
        <TouchKeys
          keys={touchKeysOf(system)}
          recent={recent.flatMap(({ name, ...by }) => {
            const keys = by[system]
            if (keys === undefined) return []
            // What comes in steps cannot be held.
            const codes = keys.includes(" ") ? undefined : codesOf(keys)
            return [{ name, codes, onTap: () => pressKeys(keys, press) }]
          })}
          held={held}
          onHold={hold}
          onPress={press}
          onDown={keepDown}
          onKeyboard={() => field.current && showKeyboard(field.current)}
          tools={
            isTablet && (
              <div className={GROUP}>
                {tools}
                {clipboard}
                {shortcuts}
                {guide}
                <Button
                  variant="secondary"
                  size="icon"
                  className="flex-none [--control:40px]"
                  aria-label="Use the screen as a trackpad"
                  aria-pressed={isPad}
                  data-on={isPad ? "" : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setPadded(!isPad)
                    setChanges(changes + 1)
                  }}
                >
                  <MousePointer2Icon />
                </Button>
              </div>
            )
          }
        />
      )}
      {/* Beside the picture, and what is between the buttons is still the picture's. */}
      <div className="pointer-events-none absolute top-3 bottom-3 left-[calc(var(--stack-inset-left,0px)+12px)] hidden flex-col gap-1.5 *:pointer-events-auto sideways:flex">
        {onBack && (
          <Button
            variant="secondary"
            size="icon"
            className="flex-none [--control:40px]"
            aria-label="Back"
            onClick={onBack}
          >
            <ChevronLeft />
          </Button>
        )}
        {tools}
        {clipboard}
        {shortcuts}
      </div>
    </div>
  )
}
