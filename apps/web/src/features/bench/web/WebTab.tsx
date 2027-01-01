import { useMode, usePage, useStackState } from "@veynode/navigation/react"
import { type BenchTab, engineOf, isLocalAddress, searchFor, type Session } from "@veynode/protocol"
import { Button, Picker, SearchInput, Toggle } from "@veynode/ui"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BugIcon,
  ClipboardPasteIcon,
  EllipsisIcon,
  MessageSquarePlusIcon,
  RotateCwIcon,
  SearchIcon,
  SmartphoneIcon,
} from "lucide-react"
import { type ReactElement, type ReactNode, useContext, useEffect, useEffectEvent, useRef, useState } from "react"

import { usePlace } from "../../../data/node"
import { type Place, yoursAt } from "../../../data/nodes"
import { unsent } from "../../../data/unsent"
import { windowBridge } from "../../../data/web"
import { Divider } from "../../../shell/Divider"
import { useFinder } from "../../../shell/finders"
import { areKeysFree, hasMouse, useFocusesUnasked } from "../../../shell/keys-free"
import { useSideways } from "../../../shell/pad/use-tablet"
import { NotConnected } from "../../../shell/NotConnected"
import { Empty } from "../../../shell/Page"
import { tell } from "../../../shell/tell"
import { useIsDark } from "../../../shell/theme"
import { useHere } from "../../../shell/use-here"
import { useKept } from "../../../shell/use-kept"
import { useIsVisible } from "../../../shell/use-visible"
import { openOutside, outsideName } from "../links"
import { FarContext, useChatBeside } from "../far"
import { bringHere, canBring } from "../localhost"
import { paramOf } from "../tab-menu"
import { useOpenTab } from "../use-tabs"
import { useTalk } from "../use-talk"
import { assign } from "../assign"
import { AddressBar } from "./AddressBar"
import { AllowBrowser } from "./AllowBrowser"
import { pasteInto } from "./clipboard"
import { FindBar } from "./FindBar"
import { overAtom } from "./here"
import { NoBrowser } from "./NoBrowser"
import { hostOf, type LivePage, problemOf } from "./page"
import { pictureOfPage } from "./pick"
import { OverPage, Tools } from "./OverPage"
import { PageMenu } from "./PageMenu"
import { Picking } from "./Picking"
import { SentNote } from "./SentNote"
import { sentAtom } from "./sent"
import { SizeFields } from "./SizeFields"
import { FIT, nameOfSize, type Size, SIZES, sizesAtom, zoomed, zoomsAtom } from "./sizes"
import { Stage } from "./Stage"
import { showsPages, useLivePage, usePageView } from "./use-page"
import { mutedAtom } from "./use-page-sound"
import { useSize } from "./use-size"
import { YoursAsks, YoursOff } from "./YourBrowser"

type Tab = Extract<BenchTab, { kind: "web" }>

/** A dev server that is being started answers after a moment. */
const RETRY_MS = 2_000
const USUAL_SHARE = 0.4

/** A web page beside a session, on the session's computer: `localhost` is that one's, wherever the person is. */
export function WebTab({ session, tab }: { session: Session; tab: Tab }) {
  const place = usePlace(session.id)
  const { webEngines, config, status } = place.view
  // The person's own is another program, also for the window on that computer.
  const isHere = !yoursAt(place, tab.engine) && showsPages(place.isHere)
  if (status !== "online" && !isHere) return <NotConnected place={place} />
  if (!isHere && webEngines && engineOf(webEngines, config.web) === undefined) return <NoBrowser place={place} />
  // Another browser has another page.
  return (
    <Browser
      key={isHere ? "here" : (tab.engine ?? config.web.engine)}
      session={session}
      tab={tab}
      place={place}
      isHere={isHere}
    />
  )
}

function Browser({ session, tab, place, isHere }: { session: Session; tab: Tab; place: Place; isHere: boolean }) {
  const { active } = usePage()
  const [attempt, setAttempt] = useState(0)
  const page = useLivePage(place.node, session.id, tab, { isHere, isSeen: active, attempt })
  const view = usePageView(page)
  const isVisible = useIsVisible()
  // It ended while nobody looked, by itself or to spare the computer it runs on.
  const comeBack = useEffectEvent(() => {
    if (page?.view().status === "ended") setAttempt(attempt + 1)
  })
  useEffect(() => {
    if (isVisible) comeBack()
  }, [isVisible])
  const yours = yoursAt(place, tab.engine)
  const { link, own } = place.view.webEngines ?? {}
  // The person has let Veynode in meanwhile, for an agent or in another tab.
  useEffect(() => {
    if (link === "on" && isVisible) comeBack()
  }, [link, isVisible])
  if (!page || !view) return null
  if (yours && view.status === "opening" && link === "asks") return <YoursAsks place={place} yours={yours.name} />
  if (yours && view.status === "ended" && link === "off")
    return <YoursOff place={place} yours={yours.name} onRetry={() => setAttempt(attempt + 1)} />
  if (view.status === "ended" && own?.isBlocked)
    return (
      <AllowBrowser
        place={place}
        sessionId={session.id}
        lacksLibraries={own.lacksLibraries}
        onRetry={() => setAttempt(attempt + 1)}
      />
    )
  if (view.status === "taken" || view.status === "ended")
    return (
      <Instead
        title={view.status === "taken" ? "This page is open somewhere else now" : (view.why ?? "The page has ended")}
        isGone={view.status === "ended"}
      >
        <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
          {view.status === "taken" ? "Show it here" : "Open again"}
        </Button>
      </Instead>
    )
  return <Shown session={session} tab={tab} place={place} page={page} isHere={isHere} isSeen={active} />
}

/** In place of the page, in the middle of what the phone leaves free. */
function Instead({ isGone, ...said }: { title: string; isGone: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-1 pb-[var(--stack-inset-bottom,0px)]">
      <Empty {...said} sticker="globe" state={isGone ? "gone" : undefined} />
    </div>
  )
}

function Shown({
  session,
  tab,
  place,
  page,
  isHere,
  isSeen,
}: {
  session: Session
  tab: Tab
  place: Place
  page: LivePage
  isHere: boolean
  isSeen: boolean
}) {
  const view = usePageView(page)
  const { url, isLoading, isBlank, canGoBack, canGoForward, problem, isLeaving, isAudible, uses } = view
  const yours = yoursAt(place, tab.engine)
  const isEmpty = url === ""
  const open = useOpenTab(session.id)
  const talk = useTalk()
  const phone = useMode() === "stack"
  const focuses = useFocusesUnasked()
  const address = useRef<HTMLInputElement>(null)
  const setSizes = useSetAtom(sizesAtom)
  const [muted, setMuted] = useAtom(mutedAtom)
  const isMuted = muted[tab.id] === true
  const [zooms, setZooms] = useAtom(zoomsAtom)
  const zoom = zooms[tab.id] ?? 1
  const zoomBy = (step: -1 | 0 | 1) => setZooms((all) => ({ ...all, [tab.id]: zoomed(all[tab.id] ?? 1, step) }))
  /** How often it was asked for. Undefined: it is closed. */
  const [finds, setFinds] = useState<number>()
  const find = () => setFinds((count = 0) => count + 1)
  const box = useRef<HTMLDivElement>(null)
  // In this window the bar is over the webview, which is not in the tab's own box.
  const over = useAtomValue(overAtom)[tab.id]
  useFinder(box, isSeen && url !== "", false, find, over)
  const [isPicking, setPicking] = useState(false)
  const { size, asks, pads } = useSize(page, tab.id, { isHere, isPicking })
  /** The bar is gone then, and all else with it: see `data-remote-screen`. */
  const isBare = useSideways() && pads
  /** What is written in the field of a tab that has no page yet. */
  const [wanted, setWanted] = useKept(`wanted ${tab.id}`, "")
  const setSent = useSetAtom(sentAtom)
  const tools = view.popups.find(({ isTools }) => isTools)
  // In the person's own browser they are in its window, which only who sits there sees.
  const hasTools = page.hasTools && !isEmpty && (!yours || place.isHere)
  const toggleTools = () => {
    if (tools) page.closeTools(tools.id)
    else void page.openTools().catch(tell)
  }
  const [share, setShare] = useState(USUAL_SHARE)
  // As the app is, until the person wants to see it the other way.
  const [chosenDark, setDark] = useState<boolean>()
  const appDark = useIsDark()
  const dark = chosenDark ?? appDark
  const [chosenDarkens, setDarkens] = useState<boolean>()
  const darkens = chosenDarkens ?? !isLocalAddress(url)
  const body = useRef<HTMLDivElement>(null)
  const chat = useChatBeside(session)
  const named = useContext(FarContext)?.tab ?? tab.id
  // A session that is a terminal has nobody to tell.
  const hasAgent = chat.agent !== undefined

  useEffect(() => {
    assign(page, { onWindow: (url) => open({ kind: "web", url, engine: tab.engine }) })
  }, [page, open, tab.engine])
  const zoomNow = useEffectEvent(zoomBy)
  useEffect(() => {
    assign(page, { onFind: () => setFinds((count = 0) => count + 1), onZoom: (step) => zoomNow(step) })
    return () => assign(page, { onFind: undefined, onZoom: undefined })
  }, [page])
  useEffect(() => {
    if (isEmpty && isSeen && focuses && areKeysFree()) address.current?.focus()
  }, [isEmpty, isSeen, focuses])
  const refused = problem?.includes("CONNECTION_REFUSED") === true && isLocalAddress(url)
  const isVisible = useIsVisible()
  useEffect(() => {
    if (!refused || !isSeen || !isVisible) return
    // One that builds the page first may take longer than that to answer.
    const timer = setInterval(() => page.view().isLoading || page.go(page.view().url, true), RETRY_MS)
    return () => clearInterval(timer)
  }, [page, refused, isSeen, isVisible])
  const { search } = useStackState()
  const hear = useEffectEvent((command: "reload" | "address" | "find") => {
    // Everything else hears these keys by itself: use-shortcuts.ts.
    if (command === "find") {
      if (url !== "" && document.activeElement?.id === tab.id) find()
      return
    }
    // The bench can show more than one: the address names the one that is used.
    const inFront = new URLSearchParams(search).get("tab")
    if (inFront !== null && inFront !== named && inFront !== paramOf(session.id, tab.id)) return
    if (command === "address") address.current?.focus()
    else page.reload()
  })
  useEffect(
    () =>
      isSeen
        ? windowBridge()?.listen((said) => {
            if (!("command" in said)) return
            if (said.command === "reload" || said.command === "address" || said.command === "find") hear(said.command)
          })
        : undefined,
    [isSeen],
  )

  /** It has what is typed next. On a touch screen that would bring up the keyboard. */
  const focusPage = () => {
    if (!hasMouse()) return
    const at = isHere ? document.getElementById(tab.id) : body.current?.querySelector<HTMLElement>("[data-page-keys]")
    at?.focus({ preventScroll: true })
  }
  const closeFind = () => {
    setFinds(undefined)
    focusPage()
  }

  const added = () => {
    talk.show()
  }
  const picture = async () => {
    const made = await pictureOfPage(page, page.view().title || "page")
    await unsent.addMade(chat.id, made, body.current?.getBoundingClientRect())
    added()
  }
  const resize = (size: Size | undefined) => {
    setSizes((sizes) => ({ ...sizes, [tab.id]: size }))
    page.keepSize(size)
  }
  const choose = (id: string) => {
    const size = SIZES.find((one) => one.id === id)
    // It has one that it got elsewhere, which would come back.
    if (!size && asks) page.refit()
    resize(size && { width: size.width, height: size.height, mobile: size.mobile })
  }
  // On another device `localhost` is that device.
  const isOfPlace = !place.isHere && isLocalAddress(url)
  const here = useHere(isOfPlace && isSeen)
  const goOutside =
    !isOfPlace || here === place
      ? () => openOutside(url)
      : canBring(here, place)
        ? () => void bringHere(here, place, url, session.id).catch(tell)
        : undefined
  const quick =
    (phone || isBare) && !isEmpty
      ? [
          { name: "Forward", icon: <ArrowRightIcon />, disabled: !canGoForward, onClick: () => void page.step(1) },
          { name: "Reload", icon: <RotateCwIcon />, onClick: () => page.reload() },
          { name: "Find in page", icon: <SearchIcon />, onClick: find },
        ]
      : []
  const more = [
    ...(isBare && hasAgent && problem === undefined
      ? [{ name: "Comment on an element", onClick: () => setPicking(true) }]
      : []),
    ...((phone || isBare) && hasTools
      ? [{ name: tools ? "Close developer tools" : "Developer tools", onClick: toggleTools }]
      : []),
    ...(hasAgent && !isEmpty ? [{ name: "Add a picture to Context", onClick: () => void picture().catch(tell) }] : []),
    ...(isEmpty || quick.length > 0 ? [] : [{ name: "Find in page", onClick: find }]),
    ...(isEmpty || size
      ? []
      : [
          { name: "Zoom in", onClick: () => zoomBy(1) },
          { name: "Zoom out", onClick: () => zoomBy(-1) },
          ...(zoom === 1 ? [] : [{ name: `Back to 100% from ${Math.round(zoom * 100)}%`, onClick: () => zoomBy(0) }]),
        ]),
    ...(page.prints && !isEmpty ? [{ name: "Save as PDF", onClick: () => void page.print().catch(tell) }] : []),
    { name: dark ? "Show in light" : "Show in dark", onClick: () => setDark(!dark) },
    ...(dark && !isEmpty
      ? [{ name: darkens ? "Show its own colors" : "Darken this page", onClick: () => setDarkens(!darkens) }]
      : []),
    { name: "Reload without cache", onClick: () => page.reload(true) },
    // That would sign them out where they are signed in for everything else.
    ...(yours ? [] : [{ name: "Clear this site's data", onClick: () => void page.clearSite().catch(tell) }]),
    ...(/^https?:/.test(url) && goOutside ? [{ name: outsideName(url), onClick: goOutside }] : []),
  ]
  const moreIn = (button: ReactElement) => (
    <Picker
      title="Page"
      align="end"
      className="w-56"
      button={button}
      choices={[]}
      value={undefined}
      onChoose={() => {}}
      quick={quick}
      more={more}
    >
      <EllipsisIcon />
    </Picker>
  )
  return (
    <div
      ref={box}
      data-remote-screen={pads ? "" : undefined}
      className={`relative flex min-h-0 flex-1 flex-col ${pads ? "sideways:bg-black" : ""}`}
    >
      {talk.mark}
      <div
        role="toolbar"
        aria-label="Browser"
        data-slot="page-bar"
        data-top-line=""
        className={`flex h-10 flex-none items-center gap-0.5 border-b px-2 max-md:h-12 max-md:gap-1 pointer-coarse:h-12 pointer-coarse:gap-1 pointer-coarse:[--finger:8px] in-data-keyboard-tight:not-focus-within:hidden ${pads ? "sideways:hidden" : ""}`}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back in the page"
          title="Back"
          disabled={!canGoBack}
          onClick={() => void page.step(-1)}
        >
          <ArrowLeftIcon />
        </Button>
        {!phone && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Forward in the page"
            title="Forward"
            disabled={!canGoForward}
            onClick={() => void page.step(1)}
          >
            <ArrowRightIcon />
          </Button>
        )}
        <AddressBar
          ref={address}
          tabId={tab.id}
          url={url}
          yours={yours?.name}
          sound={
            isAudible || isMuted
              ? { isMuted, onMute: (on) => setMuted((all) => ({ ...all, [tab.id]: on })) }
              : undefined
          }
          uses={uses}
          isLoading={isLoading}
          onGo={(written) => {
            page.go(written)
            focusPage()
          }}
          onReload={() => page.reload()}
          onStop={() => page.stop()}
          onStopDevices={() => page.stopDevices()}
        />
        {hasAgent && (
          <Toggle
            size="sm"
            className="ml-0.5 w-7 px-0 pointer-coarse:w-9"
            aria-label="Comment on an element"
            title="Comment on an element"
            disabled={isEmpty || problem !== undefined}
            pressed={isPicking}
            onPressedChange={setPicking}
          >
            <MessageSquarePlusIcon />
          </Toggle>
        )}
        <Picker
          title="Size"
          align="end"
          className="w-56"
          button={<Button variant="ghost" size="icon-sm" aria-label="Size" title="Size" />}
          choices={[
            { id: FIT, name: "Fit" },
            ...SIZES.map(({ id, name, width, height }) => ({ id, name: `${name}, ${width} × ${height}` })),
          ]}
          value={nameOfSize(size)}
          onChoose={choose}
          foot={
            size && (
              <div className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                <SizeFields size={size} onSize={resize} />
              </div>
            )
          }
        >
          <SmartphoneIcon />
        </Picker>
        {!phone && hasTools && (
          <Toggle
            size="sm"
            className="w-7 px-0 pointer-coarse:w-9"
            aria-label="Developer tools"
            title="Developer tools"
            pressed={tools !== undefined}
            onPressedChange={toggleTools}
          >
            <BugIcon />
          </Toggle>
        )}
        {!isBare && moreIn(<Button variant="ghost" size="icon-sm" aria-label="More" title="More" />)}
      </div>
      {phone && finds !== undefined && <FindBar page={page} asked={finds} onClose={closeFind} />}
      <div ref={body} className="flex min-h-0 flex-1 flex-col">
        <Stage
          tabId={tab.id}
          page={page}
          isHere={isHere}
          isSeen={isSeen}
          isPicking={isPicking}
          dark={dark}
          darkens={chosenDarkens}
        >
          {(drawn) => (
            <>
              {isEmpty && (
                <div className="absolute inset-0 flex justify-center bg-background px-4 pt-[12%]">
                  <form
                    className="w-full max-w-xl"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!wanted.trim()) return
                      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                      page.go(wanted)
                      focusPage()
                    }}
                  >
                    <SearchInput
                      label="Search Google, or enter an address"
                      enterKeyHint="go"
                      autoComplete="off"
                      value={wanted}
                      onChange={(e) => setWanted(e.target.value)}
                    />
                  </form>
                </div>
              )}
              {/* A server that takes long to answer would else leave the browser's white there, also in the dark. */}
              {isBlank && !isEmpty && problem === undefined && (
                <div className="absolute inset-0 flex bg-background pb-[var(--page-foot,0px)]">
                  {isLoading && (
                    // Not at once: most pages are there before anybody could read it.
                    <div className="flex flex-1 animate-in fade-in delay-500 fill-mode-backwards">
                      <Empty title={`Loading ${hostOf(url)}`} />
                    </div>
                  )}
                </div>
              )}
              {problem !== undefined && (
                <div className="absolute inset-0 flex bg-background pb-[var(--page-foot,0px)]">
                  {isLeaving ? (
                    <Empty title={`Loading ${hostOf(url)}`} />
                  ) : (
                    <Empty
                      title={problemOf(problem, url, place.isHere ? "this computer" : place.name)}
                      sticker="globe"
                      state="failed"
                    >
                      <Button variant="outline" onClick={() => page.reload()}>
                        Try again
                      </Button>
                      {/* Such as "node.js", which is a name as well as an address. */}
                      {problem.includes("NAME_NOT_RESOLVED") && (
                        <Button variant="outline" onClick={() => page.go(searchFor(hostOf(url)))}>
                          Search for {hostOf(url)}
                        </Button>
                      )}
                    </Empty>
                  )}
                </div>
              )}
              {isPicking && !problem && (
                <Picking
                  page={page}
                  isHere={isHere}
                  sessionId={chat.id}
                  drawn={drawn}
                  onAdded={added}
                  onSent={() => {
                    setPicking(false)
                    setSent((all) => ({ ...all, [tab.id]: {} }))
                  }}
                  onEnd={() => setPicking(false)}
                />
              )}
              {!phone && finds !== undefined && (
                <FindBar page={page} asked={finds} scale={drawn.scale} onClose={closeFind} />
              )}
              <PageMenu
                page={page}
                isHere={place.isHere}
                onOpen={(url) => open({ kind: "web", url, engine: tab.engine })}
              />
              <SentNote
                session={chat}
                tabId={tab.id}
                page={page}
                isAway={isPicking}
                onTalk={phone ? () => talk.show() : undefined}
              />
              <OverPage
                page={page}
                node={place.node}
                sessionId={session.id}
                dark={dark}
                takesKeys={() => !page.isAgents && (areKeysFree() || document.activeElement?.id === tab.id)}
                onDone={focusPage}
              />
            </>
          )}
        </Stage>
        {tools && (
          <>
            <Divider
              label="Resize the developer tools"
              upright={false}
              shareAt={({ clientY }) => {
                const box = body.current?.getBoundingClientRect()
                return box && Math.min(0.8, Math.max(0.15, (box.bottom - clientY) / box.height))
              }}
              onDraw={setShare}
              onShare={setShare}
              onReset={() => setShare(USUAL_SHARE)}
            />
            <div className="flex min-h-0 flex-none" style={{ height: `${share * 100}%` }}>
              <Tools
                key={tools.id}
                popup={tools}
                node={place.node}
                sessionId={session.id}
                dark={dark}
                takesKeys={() => areKeysFree()}
                onEnd={() => page.dropPopup(tools.id)}
              />
            </div>
          </>
        )}
      </div>
      {/* As on the screen of a computer: see Desktop.tsx. */}
      {isBare && (
        <div className="pointer-events-none absolute top-3 bottom-3 left-[calc(var(--stack-inset-left,0px)+12px)] flex flex-col gap-1.5 *:pointer-events-auto">
          <Beside name="Back in the page" disabled={!canGoBack} onClick={() => void page.step(-1)}>
            <ArrowLeftIcon />
          </Beside>
          <Beside name="Reload" onClick={() => page.reload()}>
            <RotateCwIcon />
          </Beside>
          <Beside name="Paste" onClick={() => pasteInto(page)}>
            <ClipboardPasteIcon />
          </Beside>
          {moreIn(<Button variant="secondary" size="icon" className="flex-none [--control:40px]" aria-label="More" />)}
        </div>
      )}
    </div>
  )
}

/** A button beside the picture. What has the keyboard keeps it. */
function Beside({
  name,
  disabled,
  onClick,
  children,
}: {
  name: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant="secondary"
      size="icon"
      className="flex-none [--control:40px]"
      aria-label={name}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
