import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import type {
  DrawComputer,
  DrawLinkedPicture,
  DrawPicture,
  DrawPoster,
  DrawVideo,
  RowParts,
  SetsUp,
} from "@veynode/chat"
import { isWaiting, type ShownItem, type ToolItem } from "@veynode/chat/log"
import { type Answer, mediaType, type Session, SIGN_IN_WAYS_SINCE } from "@veynode/protocol"
import { useCallback, useMemo } from "react"

import { Disconnected } from "../../../data/link"
import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import type { Place } from "../../../data/nodes"
import { useComputerLook } from "../../../shell/ComputerIcon"
import { useMode } from "@veynode/navigation/react"
import { useAppNavigator } from "../../../navigation"
import { signInParam } from "../../../shell/agent-sign-in"
import { tell } from "../../../shell/tell"
import { useOpenMedia } from "../file/FileMedia"
import { usePoint } from "../pointed"
import { wholeQuery } from "../queries"
import { useOpenTab } from "../use-tabs"
import { ComputerOf } from "./ComputerOf"
import { LinkedPicture } from "./LinkedPicture"
import { NamedPicture } from "./NamedPicture"
import { useOpenPicture } from "./PictureOverlay"
import { Poster } from "./Poster"
import { VideoInPlace } from "./VideoInPlace"

/** Another function when the connection is back (`_status`): what is open and did not come is asked for again. */
const wholeReader = (queries: QueryClient, sessionId: string, _status: string) => (call: ToolItem) =>
  queries.fetchQuery(wholeQuery(sessionId, call))

/** What is drawn of pictures and videos in a message. Also in a chat that only begins, whose id is `NEW_CHAT`. */
export function useSentParts(chat: string) {
  const drawPicture = useCallback<DrawPicture>(
    (named, room) => <NamedPicture {...room} chat={chat} named={named} />,
    [chat],
  )
  const drawPoster = useCallback<DrawPoster>(
    ({ path, name, size }) => <Poster chat={chat} path={path} name={name} size={size} />,
    [chat],
  )
  return { drawPicture, drawPoster }
}

/** What the rows of a session need of this page, in its talk and in the dialog of a line of steps. */
export function useRowParts({ id: sessionId, cwd, agent, parentSessionId }: Session): RowParts {
  const navigator = useAppNavigator()
  const place = usePlace(sessionId)
  const { node: there, view } = place
  const { status } = view
  const retrying = useOfSession(sessionId, ({ state }) => state.retrying)
  const onAnswer = useCallback(
    // It shows at once. An answer nobody waits for any more is nothing to tell.
    (requestId: string, answer: Answer) =>
      void there.request("session/answer", { sessionId, requestId, answer }).catch((error: Error) => {
        if (error instanceof Disconnected || isWaiting(there.session(sessionId).timeline, requestId)) tell(error)
      }),
    [there, sessionId],
  )
  const queries = useQueryClient()
  const readWhole = wholeReader(queries, sessionId, status)
  const retry = useCallback(
    () => there.request("session/retry", { sessionId }).then(() => {}, tell),
    [there, sessionId],
  )
  const { id: computerId } = place
  // What a side chat shows is beside the same chat, whose page may not read all of its files.
  const openTab = useOpenTab(parentSessionId ?? sessionId)
  const saysWays = place.view.protocol >= SIGN_IN_WAYS_SINCE
  const signIn = useCallback(
    ({ itself, hasKey }: Parameters<NonNullable<RowParts["onSignIn"]>>[0]) => {
      const id = itself ?? agent
      if (itself !== undefined && !saysWays) openTab({ kind: "terminal", signsInTo: itself })
      else if (id !== undefined)
        // Another `place` when anything of its computer changes: only which one it is counts.
        navigator.openOverlay("agent-sign-in", {
          param: signInParam({ id: computerId } as Place, id, hasKey ? "key" : "chat"),
        })
    },
    [navigator, agent, computerId, saysWays, openTab],
  )
  const goesOnAt = useOfSession(sessionId, ({ state }) => state.goesOnAt)
  const goOn = useMemo(
    () =>
      goesOnAt === undefined
        ? undefined
        : {
            at: goesOnAt,
            onChange: (on: boolean) => there.request("session/go_on", { sessionId, on }).then(() => {}, tell),
          },
    [there, sessionId, goesOnAt],
  )
  const { drawPicture, drawPoster } = useSentParts(sessionId)
  const drawLinked = useCallback<DrawLinkedPicture>(
    (picture) => <LinkedPicture {...picture} chat={sessionId} />,
    [sessionId],
  )
  const drawVideo = useCallback<DrawVideo>(
    (path, pressed) => <VideoInPlace key={path} chat={sessionId} path={path} pressed={pressed} />,
    [sessionId],
  )
  const drawComputer = useCallback<DrawComputer>((chat) => <ComputerOf chat={chat} />, [])
  const computer = place.isHere ? "this computer" : place.name
  const { sticker, color } = useComputerLook(place)
  const setsUp = useMemo<SetsUp>(
    () => ({
      ...{ computer, sticker, color },
      onDo:
        status === "online"
          ? (to) => there.request("session/setup", { sessionId, to }).then(() => {}, tell)
          : undefined,
    }),
    [there, sessionId, status, computer, sticker, color],
  )
  const onMedia = useOpenMedia(sessionId)
  const phone = useMode() === "stack"
  const point = usePoint()
  const onShown = useCallback(
    ({ path, url, lines }: ShownItem) => {
      if (path === undefined) openTab({ kind: "web", url })
      else if (mediaType(path) !== undefined && (phone || parentSessionId !== undefined)) onMedia(path)
      else {
        openTab({ kind: "file", path })
        if (lines) point(parentSessionId ?? sessionId, path, lines)
      }
    },
    [openTab, point, onMedia, phone, sessionId, parentSessionId],
  )
  return {
    cwd,
    retrying,
    onAnswer,
    onRetry: status === "online" ? retry : undefined,
    onSignIn: status === "online" ? signIn : undefined,
    goOn: status === "online" ? goOn : undefined,
    onPicture: useOpenPicture(sessionId),
    onMedia,
    onShown,
    readWhole,
    drawPicture,
    drawLinked,
    drawPoster,
    drawVideo,
    drawComputer,
    setsUp,
  }
}
