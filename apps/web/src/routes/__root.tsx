import { QueryClientProvider } from "@tanstack/react-query"
import {
  createRootRoute,
  HeadContent,
  Scripts,
  type StaticDataRouteOption,
  useHydrated,
  useRouter,
} from "@tanstack/react-router"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { type ReactNode, useEffect, useState } from "react"
import { StackProvider } from "@veynode/navigation/react"
import { NO_ZOOM } from "@veynode/protocol"
import { MOBILE_BREAKPOINT, MotionProvider, toast } from "@veynode/ui"

import appCss from "../app.css?url"
import { BASE, HOSTED } from "../data/hosted"
import { mailedLink } from "../data/mailed-link"
import { nodes, useNode, useOfNodes, usePlaces } from "../data/node"
import type { Place } from "../data/nodes"
import type { Row } from "../data/row-of"
import { windowBridge } from "../data/web"
import { createQueryClient } from "../data/queries"
import { type AskedLink, askedLinkAtom } from "../features/bench/asked-link"
import { createAppNavigator, HOME, NOT_FOUND } from "../navigation"
import { overlays } from "../overlays"
import { addsFirstAtom, unsavedCode } from "../shell/account"
import { useAppMicrophones } from "../shell/app-microphones"
import { saveFromApp } from "../shell/save-from-app"
import { AppError } from "../shell/Page"
import { later, loadTheRest } from "../shell/later"
import { Shell } from "../shell/Shell"
import { readScript, Splash } from "../shell/Splash"
import { tell } from "../shell/tell"
import { followTheme, readTheme, setAppearance } from "../shell/theme"

const Keys = later(async () => (await import("../features/agents/Keys")).Keys, null)
const Taskbar = later(async () => (await import("../features/agents/Taskbar")).Taskbar, null)

export const Route = createRootRoute({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      // Nobody zooms it with two fingers, nor does iOS for a field with small letters. For the first see `NO_ZOOM` too.
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
      },
      {
        name: "description",
        content: "Your coding agents, terminals and desktops, on all your computers, in one place.",
      },
      // At veynode.com search engines are for the website: here is nothing to read before the person signs in.
      ...(BASE !== "/" ? [{ name: "robots", content: "noindex" }] : []),
      { title: titleOf(nodes.view().sessions, matches.at(-1)?.staticData.page?.title, matches.at(-1)?.params) },
      // On an iPhone's home screen. The page is drawn under the status bar, whose words are black or white by what is
      // there (iOS 27.3). iOS keeps the style from when the page was put there. `--stack-window` in app.css goes with it.
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Veynode" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: `${BASE}favicon.ico`, sizes: "32x32" },
      { rel: "apple-touch-icon", href: `${BASE}apple-touch-icon.png` },
    ],
  }),
  shellComponent: Document,
  component: App,
  errorComponent: AppError,
})

/** A page's title: a session's own when it shows one. The router sets it on a new page, the stack from then on. */
function titleOf(
  sessions: Row[],
  title: NonNullable<StaticDataRouteOption["page"]>["title"],
  params: { sessionId?: string } = {},
) {
  const session = sessions.find(({ id }) => id === params.sessionId)
  return session?.title ?? (typeof title === "string" ? title : NOT_FOUND)
}

const sameTitles = (a: Row[], b: Row[]) =>
  a === b || (a.length === b.length && a.every(({ id, title }, i) => b[i]!.id === id && b[i]!.title === title))

function Document({ children }: { children: ReactNode }) {
  return (
    // The scripts mark this element before React sees it.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* Without https a browser gives the page no keys. veynode.com itself does not lead there. */}
        {BASE !== "/" && (
          <script dangerouslySetInnerHTML={{ __html: 'if(!isSecureContext)location.protocol="https:"' }} />
        )}
        <script dangerouslySetInnerHTML={{ __html: NO_ZOOM }} />
        <script dangerouslySetInnerHTML={{ __html: readTheme }} />
        <script dangerouslySetInnerHTML={{ __html: readScript }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

/**
 * The build writes the logo into each document. The pages come from the person's own computers over an
 * encrypted link, so only the browser ever draws them.
 *
 * The stack shows the pages, several at a time, so there is no `<Outlet />` here or in any route.
 */
function App() {
  const started = useHydrated()
  const [isSeen, setSeen] = useState(false)
  return (
    <MotionProvider>
      {/* Before the app: app.css asks for what comes after it. */}
      {!isSeen && <Splash started={started} onGone={() => setSeen(true)} />}
      {started && <Live isSeen={isSeen} />}
    </MotionProvider>
  )
}

/** Only a gateway's page has it: there the person may not be signed in. */
const Gate = HOSTED && later(async () => (await import("../features/gate/Gate")).Gate, <div data-slot="waiting-page" />)

/** A computer that is only controlled begins with this in place of the chats. */
const ControlledPage = later(
  async () => (await import("../features/gate/ControlledPage")).ControlledPage,
  <div data-slot="waiting-page" />,
)

const HeldFiles = later(async () => (await import("../features/bench/disk/HeldFiles")).HeldFiles, null)
const Transfers = later(async () => (await import("../features/bench/disk/Transfers")).Transfers, null)
const CarriedTab = later(async () => (await import("../features/bench/CarriedTab")).CarriedTab, null)

const LinkMenu = later(async () => (await import("../features/bench/LinkMenu")).LinkMenu, null)

/** The person may have closed the dialog while they sign in in their browser. */
const PageAnswer = !HOSTED && later(async () => (await import("../shell/PageSignIn")).PageAnswer, null)

const Toasts = later(async () => (await import("../shell/Toasts")).Toasts, null)

const Notices = later(async () => (await import("../shell/notices")).Notices, null)

/** The window of `vn desktop` shows web pages itself, over the tabs they are in. */
const WebViews = later(async () => (await import("../features/bench/web/WebViews")).WebViews, null)

// These two are out here: React Compiler skips a component with an `import()` in it, or that writes to what a hook gave.
const loadStickerActions = () => import("@veynode/ui/sticker-actions")

function hearNodes(places: Place[], askWhere: (link: AskedLink) => void) {
  for (const { node } of places) {
    node.apps.onLink = (url, sessionId, server) => askWhere({ url, sessionId, server })
    node.apps.onSave = saveFromApp
    node.apps.onFail = (message) => toast.error(message)
    node.onAppearance = setAppearance
  }
}

/** `isSeen`: the logo has made way for the page. */
function Live({ isSeen }: { isSeen: boolean }) {
  const router = useRouter()
  const [navigator] = useState(() => createAppNavigator(router, { base: BASE, overlays }))
  const [queries] = useState(() => createQueryClient(tell))
  const askWhere = useSetAtom(askedLinkAtom)
  // A session may get another title while its page is open: the stack is given `title` anew when `sessions` changes.
  const places = usePlaces()
  const sessions = useOfNodes(() => nodes.view().sessions, sameTitles)
  useEffect(() => hearNodes(places, askWhere), [places, askWhere])
  useAppMicrophones(navigator)
  useEffect(
    () =>
      followTheme(() => {
        for (const { node } of nodes.view().places) {
          node.apps.themeChanged()
          node.terminals.themeChanged()
        }
      }),
    [],
  )
  const { computers, controlled, status } = useNode()
  // Any other address was opened for what is there.
  const [isAtStart, setAtStart] = useState(() => ["/", HOME].includes(navigator.getState().path))
  // Nor does it take the place of the app where that is in use already.
  const isFree = status === "online" && !controlled
  useEffect(() => {
    if (isFree) setAtStart(false)
  }, [isFree])
  // Each has to be seen to its end, also by whoever is signed in and has computers.
  const isLed = useAtomValue(mailedLink) !== undefined
  // Shown now, or never seen to be saved.
  const hasUnsavedCode = useAtomValue(unsavedCode) !== undefined
  const hasNone = computers.length === 0
  const [addsFirst, setAddsFirst] = useAtom(addsFirstAtom)
  // Once it is there. Without the last one the gate looks again who is signed in.
  useEffect(() => {
    if (!hasNone) setAddsFirst(false)
  }, [hasNone, setAddsFirst])
  const isAtGate = HOSTED && ((hasNone && !addsFirst) || isLed || hasUnsavedCode)
  // On a slow line the rest would hold up the sign-in, which needs none of it.
  const wantsRest = !isAtGate || isSeen
  // The font of code (`--font-mono`), before a talk is drawn: when it comes later, the heights of all rows are worked out
  // again. The sign-in asks for it too: whether the page is that is known only when a kept talk may be drawn already.
  // So is that of three signs in a terminal, which every system has or has not: with the first terminal it would come late.
  useEffect(() => {
    void document.fonts.load('14px "JetBrains Mono Variable"').catch(() => {})
    void document.fonts.load('14px "Terminal Symbols"', "\u23fa").catch(() => {})
  }, [])
  // What stickers do as they are pointed at or pressed comes after the first script, and its style with it.
  useEffect(() => {
    let stop: (() => void) | undefined
    let current = true
    loadStickerActions().then(
      ({ listenToStickers }) => {
        if (current) stop = listenToStickers()
      },
      () => {},
    )
    return () => {
      current = false
      stop?.()
    }
  }, [])
  useEffect(() => {
    if (wantsRest) void loadTheRest()
  }, [wantsRest])
  useEffect(() => {
    const settle = () => nodes.view().places.forEach(({ node }) => void node.settle())
    window.addEventListener("pagehide", settle)
    return () => window.removeEventListener("pagehide", settle)
  }, [])
  return (
    <QueryClientProvider client={queries}>
      <StackProvider
        navigator={navigator}
        breakpoint={MOBILE_BREAKPOINT}
        title={({ notFound, stack }) =>
          titleOf(sessions, notFound ? undefined : stack.at(-1)?.title, stack.at(-1)?.params)
        }
      >
        {Gate && isAtGate ? (
          <Gate />
        ) : isAtStart && controlled ? (
          <ControlledPage {...controlled} onOpen={() => setAtStart(false)} />
        ) : (
          <>
            <Shell />
            <Keys />
            {windowBridge()?.setChats && <Taskbar />}
          </>
        )}
        {windowBridge() && <WebViews />}
        <LinkMenu />
        <Notices />
        {PageAnswer && <PageAnswer />}
        <CarriedTab />
        <HeldFiles />
        <Transfers />
        <Toasts />
      </StackProvider>
    </QueryClientProvider>
  )
}
