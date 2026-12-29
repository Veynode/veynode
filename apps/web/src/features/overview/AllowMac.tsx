import { queryOptions, useMutation, useQuery } from "@tanstack/react-query"
import { COMPUTER_PERMISSIONS } from "@veynode/protocol"
import { Button, Spinner } from "@veynode/ui"
import { atom, useAtom, useSetAtom } from "jotai"
import { CheckIcon, XIcon } from "lucide-react"
import { type ReactNode, useEffect } from "react"

import { type Place, placeKey } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { allowComputerUse, computerUseQuery } from "../../shell/computer-use"
import { orElse, savedAtom } from "../../shell/use-saved"
import { useIsVisible } from "../../shell/use-visible"
import { allowStep } from "./allow-steps"
import "./allow-mac.css"

/** The person has put the card away. Settings, Computers has the same. */
const allowClosed = savedAtom("allow-closed", orElse<boolean>(false))
/** They have pressed Allow. It is still so when they come back to the page. */
const allowing = atom(false)

/** So long it says that all is ready. */
const READY_MS = 5_000
/** That computer gives the same answer again for 5 s, also when it was a no. */
const NEW_ANSWER_MS = 5_500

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
 * control it. Only somebody who is there can give that, and from afar it would be too late to find out.
 */
export function AllowMac({ place }: { place: Place }) {
  const [isClosed, setClosed] = useAtom(allowClosed)
  const [isAllowing, setAllowing] = useAtom(allowing)
  const { data: status } = useQuery({
    ...computerUseQuery(place),
    enabled: !isClosed || isAllowing,
    // Until Allow is pressed it is enough to look when the person comes back to the window.
    ...(!isAllowing && { refetchInterval: false }),
  })
  const allow = useMutation({ ...allowComputerUse, onSuccess: () => setAllowing(true) })
  const step = allowStep(status, isAllowing, isClosed)
  if (!status || !step) return null
  if (step === "look") return <Trial place={place} />
  const close = () => {
    setClosed(true)
    setAllowing(false)
  }
  const all = COMPUTER_PERMISSIONS.length
  const press = { busy: allow.isPending, onClick: () => allow.mutate(place) }
  return step === "ask" ? (
    <Card
      place={place}
      title="Use this Mac from your other devices"
      detail="macOS asks you to allow it"
      onClose={close}
    >
      <Button size="sm" {...press}>
        Allow
      </Button>
    </Card>
  ) : (
    <Card
      place={place}
      title="Go on in System Settings"
      detail={`${all - status.missing.length} of ${all} allowed`}
      onClose={close}
    >
      {/* They may have closed System Settings halfway. */}
      <Button size="sm" variant="outline" {...press}>
        Open again
      </Button>
    </Card>
  )
}

/** macOS says that all is given. Only a picture shows that it works. */
function Trial({ place }: { place: Place }) {
  const setAllowing = useSetAtom(allowing)
  const { isSuccess, isError, isFetching, refetch } = useQuery(trialQuery(place))
  const isSeen = useIsVisible()
  useEffect(() => {
    if (!isSuccess || !isSeen) return
    const timer = setTimeout(() => setAllowing(false), READY_MS)
    return () => clearTimeout(timer)
  }, [isSuccess, isSeen, setAllowing])
  const onEnd = () => setAllowing(false)
  if (isSuccess)
    return (
      <Card place={place} title="Ready for your other devices" detail="Its screen can be seen" onClose={onEnd}>
        <CheckIcon aria-hidden />
      </Card>
    )
  if (isError)
    return (
      <Card
        place={place}
        title="The screen cannot be seen yet"
        detail="It is allowed, but no picture came"
        onClose={onEnd}
      >
        <Button size="sm" variant="outline" busy={isFetching} onClick={() => void refetch()}>
          Try again
        </Button>
      </Card>
    )
  return (
    <Card place={place} title="Looking at the screen" detail="Both are allowed" onClose={onEnd}>
      <Spinner />
    </Card>
  )
}

type CardProps = { place: Place; title: string; detail: string; onClose: () => void; children: ReactNode }

/** As high in each step. `children`: its foot, what there is to do or how it stands. */
function Card({ place, title, detail, onClose, children }: CardProps) {
  return (
    <aside data-slot="allow-mac" aria-label="Use this Mac from your other devices">
      <ComputerIcon place={place} size={36} />
      <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
        <XIcon />
      </Button>
      <div role="status">
        <p>{title}</p>
        <p>{detail}</p>
      </div>
      <div data-part="foot">{children}</div>
    </aside>
  )
}
