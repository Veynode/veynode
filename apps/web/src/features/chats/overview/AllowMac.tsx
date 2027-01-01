import { queryOptions, useMutation, useQuery } from "@tanstack/react-query"
import { COMPUTER_PERMISSIONS, type ComputerUseStatus, DISK_SINCE, type DiskAccess } from "@veynode/protocol"
import { Button, Spinner, Sticker, type StickerKind } from "@veynode/ui"
import { atom, useAtom } from "jotai"
import { CheckIcon, XIcon } from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { nodeMutation } from "../../../data/queries"
import { windowBridge } from "../../../data/web"
import { useAppNavigator } from "../../../navigation"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { allowComputerUse, computerUseQuery } from "../../../shell/computer-use"
import { diskQuery, restartForDisk } from "../../../shell/disk-access"
import { useNoticesHere } from "../../../shell/use-notices-here"
import { orElse, savedAtom } from "../../../shell/use-saved"
import { useIsVisible } from "../../../shell/use-visible"
import { type Acting, allowCard, screenStep } from "./allow-steps"
import "./allow-mac.css"

/** The person has put the card away while the screen was missing. Settings, Computers has the same. */
const allowClosed = savedAtom("allow-closed", orElse<boolean>(false))
/** And while only the rest was missing. */
const moreClosed = savedAtom("allow-more-closed", orElse<boolean>(false))
/** What they have pressed. It is still so when they come back to the page. */
const actingAtom = atom<Acting>()

/** So long it says that all is ready. */
const READY_MS = 5_000
/** That computer gives the same answer again for 5 s, also when it was a no. */
const NEW_ANSWER_MS = 5_500
/** The person is in System Settings meanwhile. */
const LOOK_MS = 2_000

/** Whether a picture of the screen comes. The picture itself is not kept. */
const trialQuery = (place: Place) =>
  queryOptions({
    queryKey: ["screen-trial", placeKey(place)],
    queryFn: async () => {
      const { data } = await place.node.request("desktop/picture", {})
      if (!data) throw new Error("The picture is empty")
      return true
    },
    // What was given a moment ago may not have reached every program yet.
    retry: 1,
    retryDelay: NEW_ANSWER_MS,
    gcTime: 0,
    staleTime: Infinity,
  })

/**
 * Over the foot of Overview, at the Mac the person sits at: what macOS wants before their other devices can see and
 * control it, and what else is good to have. Only somebody who is there can give the first, and from afar it would be too
 * late to find out.
 */
export function AllowMac({ place }: { place: Place }) {
  const [isClosed, setClosed] = useAtom(allowClosed)
  const [isMoreClosed, setMoreClosed] = useAtom(moreClosed)
  const [acting, setActing] = useAtom(actingAtom)
  const isOver = isClosed && isMoreClosed && acting === undefined
  const online = place.view.status === "online"
  const { data: status } = useQuery({
    ...computerUseQuery(place),
    enabled: online && !isOver,
    // Until Allow is pressed it is enough to look when the person comes back to the window.
    ...(acting !== "screen" && { refetchInterval: false }),
  })
  const [asksFiles, setAsksFiles] = useState(false)
  const hasDisk = place.view.protocol >= DISK_SINCE
  const { data: access } = useQuery({
    ...diskQuery(place),
    enabled: online && hasDisk && !isOver,
    refetchInterval: ({ state }) => (asksFiles && state.data?.state === "missing" ? LOOK_MS : false),
  })
  const notices = useNoticesHere()
  const files = hasDisk ? access && access.state : null
  const isBlocked = notices.problem === "Blocked"
  const isLooking = acting === "screen" && status?.missing.length === 0
  const trial = useQuery({ ...trialQuery(place), enabled: online && isLooking })
  const card = allowCard({
    status,
    files,
    notices: notices.isOn ? "on" : isBlocked ? "blocked" : notices.problem ? null : "off",
    isSeen: trial.isSuccess,
    acting,
    isClosed,
    isMoreClosed,
  })
  const isVisible = useIsVisible()
  useEffect(() => {
    if (card !== "ready" || !isVisible) return
    const timer = setTimeout(() => setActing(undefined), READY_MS)
    return () => clearTimeout(timer)
  }, [card, isVisible, setActing])
  if (!card || !status) return null
  const close = () => {
    if (status.missing.length > 0) setClosed(true)
    setMoreClosed(true)
    setActing(undefined)
  }
  /** One of the optional ones was pressed: the card stays until it can say that it is given. */
  const act = () => setActing(acting ?? "more")
  const hasScreen = card === "all" || acting === "screen"
  const hasFiles = files != null
  const hasNotices = notices.isOn || isBlocked || !notices.problem
  return (
    <aside data-slot="allow-mac" aria-label="What macOS asks you to allow">
      <ComputerIcon place={place} size={36} />
      <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
        <XIcon />
      </Button>
      <h2>
        {card === "ready"
          ? "This Mac is ready"
          : hasScreen
            ? "Use this Mac from your other devices"
            : "Allow more on this Mac"}
      </h2>
      {hasScreen && (
        <ul>
          <ScreenRow
            place={place}
            missing={status.missing}
            acting={acting}
            onAsk={() => setActing("screen")}
            trial={trial}
          />
        </ul>
      )}
      {hasScreen && (hasFiles || hasNotices) && <h3>Optional</h3>}
      <ul>
        {hasFiles && (
          <FilesRow
            place={place}
            state={files}
            isAsked={asksFiles}
            onAsk={() => {
              act()
              setAsksFiles(true)
            }}
          />
        )}
        {hasNotices && <NoticesRow notices={notices} isBlocked={isBlocked} onAsk={act} />}
      </ul>
    </aside>
  )
}

type ScreenRowProps = {
  place: Place
  missing: ComputerUseStatus["missing"]
  acting: Acting | undefined
  onAsk: () => void
  trial: { isSuccess: boolean; isError: boolean; isFetching: boolean; refetch: () => unknown }
}

function ScreenRow({ place, missing, acting, onAsk, trial }: ScreenRowProps) {
  const allow = useMutation({ ...allowComputerUse, onSuccess: onAsk })
  const press = { size: "sm", busy: allow.isPending, onClick: () => allow.mutate(place) } as const
  const step = screenStep(missing, acting)
  const row = (detail: string, end: ReactNode) => (
    <Row sticker="monitor" name="Screen and control" detail={detail}>
      {end}
    </Row>
  )
  if (step === "ask") return row("macOS wants you to allow it", <Button {...press}>Allow</Button>)
  if (step === "settings") {
    const all = COMPUTER_PERMISSIONS.length
    return row(
      `${all - missing.length} of ${all} allowed`,
      // They may have closed System Settings halfway.
      <Button {...press} variant="outline">
        Open again
      </Button>,
    )
  }
  // macOS says that all is given. Only a picture shows that it works.
  if (trial.isSuccess) return row("Ready for your other devices", <Done />)
  if (trial.isError)
    return row(
      "No picture came yet",
      <Button size="sm" variant="outline" busy={trial.isFetching} onClick={() => void trial.refetch()}>
        Try again
      </Button>,
    )
  return row("Looking at the screen", <Spinner />)
}

type FilesRowProps = { place: Place; state: DiskAccess["state"]; isAsked: boolean; onAsk: () => void }

function FilesRow({ place, state, isAsked, onAsk }: FilesRowProps) {
  const open = useMutation({ ...nodeMutation("disk/settings", place.node), onSuccess: onAsk })
  const restart = useMutation(restartForDisk)
  const row = (detail: string, end: ReactNode) => (
    <Row sticker="folder" name="All files" detail={detail}>
      {end}
    </Row>
  )
  if (state === "allowed") return row("Agents can read them", <Done />)
  if (restart.isPending) return row("Veynode starts again", <Spinner />)
  if (state === "restart")
    return row(
      "Chats and terminals go on",
      <Button size="sm" variant="outline" onClick={() => restart.mutate(place)}>
        Restart
      </Button>,
    )
  return row(
    isAsked ? "Go on in System Settings" : "Agents see your mail too",
    <Button size="sm" variant="outline" busy={open.isPending} onClick={() => open.mutate({})}>
      {isAsked ? "Open again" : "Allow"}
    </Button>,
  )
}

type NoticesRowProps = { notices: ReturnType<typeof useNoticesHere>; isBlocked: boolean; onAsk: () => void }

function NoticesRow({ notices: { turn, isOn }, isBlocked, onAsk }: NoticesRowProps) {
  const navigator = useAppNavigator()
  const row = (detail: string, end: ReactNode) => (
    <Row sticker="bell" name="Notifications" detail={detail}>
      {end}
    </Row>
  )
  if (isOn) return row("When an agent waits for you", <Done />)
  if (turn.isPending)
    // The question of the system has its Allow in a menu. A browser asks by itself.
    return row(windowBridge() ? "Choose Allow under Options" : "Allow it in your browser", <Spinner />)
  if (isBlocked)
    return row(
      "Blocked on this Mac",
      <Button size="sm" variant="outline" onClick={() => navigator.openOverlay("settings", { param: "notifications" })}>
        Show how
      </Button>,
    )
  return row(
    "When an agent waits for you",
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        onAsk()
        turn.mutate(true)
      }}
    >
      Allow
    </Button>,
  )
}

const Done = () => <CheckIcon aria-label="Allowed" />

type RowProps = { sticker: StickerKind; name: string; detail: string; children: ReactNode }

/** As high in each step. `children`: its end, what there is to do or how it stands. */
function Row({ sticker, name, detail, children }: RowProps) {
  return (
    <li>
      <Sticker kind={sticker} size={28} />
      <div>
        <p>{name}</p>
        <p role="status">{detail}</p>
      </div>
      {children}
    </li>
  )
}
