import { useMutation, useQuery } from "@tanstack/react-query"
import { Link, useMode } from "@veynode/navigation/react"
import { Button } from "@veynode/ui"
import { ChevronRightIcon, PlusIcon } from "lucide-react"

import { usePlaces } from "../../data/node"
import { type Place, placeKey, showsDesktop, tooOld } from "../../data/nodes"
import { COMPUTER_SETTINGS, computerParam, useAppNavigator } from "../../navigation"
import { accountQuery, ONLY_CONTROLLED, useOnlyControlled } from "../../shell/account"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { stateOf } from "../../shell/reach"
import { UpdateMark } from "../../shell/UpdateMark"
import { UpdatePill } from "../../shell/UpdatePill"
import { canStart, isUnderWay, useUpdating, wordsOf } from "../../shell/updating"
import { useScreenTab } from "../bench/global-tabs"
import { ComputerActions, ComputerSettings } from "./ComputerSettings"
import { Row, Rows } from "./Rows"

/** The computer the page comes from and the others of the account, each leading to its settings. A single one has them here. */
export function ComputerList() {
  const places = usePlaces()
  const [first, ...others] = places
  const only = others.length === 0 ? first : undefined
  return (
    <div className="flex flex-col gap-4">
      <Rows>
        {places.map((place) => (
          <ComputerRow key={placeKey(place)} place={place} isOnly={place === only} />
        ))}
      </Rows>
      {only ? <ComputerSettings place={only} /> : <Updates places={places} />}
    </div>
  )
}

/** Of all of them at once. How far each is stands in its row. */
function Updates({ places }: { places: Place[] }) {
  const { step, start, show } = useUpdating()
  const check = useMutation({ mutationFn: checkAll })
  const waiting = places.filter((place) => step(place) && !isUnderWay(step(place)))
  const found = places.filter((place) => canStart(step(place)))
  const [next, ...otherNext] = new Set(
    found.map((place) => {
      const current = step(place)
      return (current?.is === "found" ? current.next : undefined) ?? place.view.update?.next
    }),
  )
  const versions = new Set(places.flatMap(({ view }) => (view.status === "online" && view.update?.version) || []))
  const known = versions.size === 1 ? [...versions] : []
  // The Store gets a version some days after npm.
  const newest = places.some(({ view }) => view.update?.fromStore) ? "Each has the newest it can get" : "Up to date"
  if (found.length > 0)
    return (
      <Rows>
        <Row
          name={next && otherNext.length === 0 ? `Veynode ${next}` : "New version"}
          detail={found.length === 1 ? `For ${found[0]?.name}` : `For ${found.length} computers`}
        >
          <Button size="sm" onClick={() => void start(found)}>
            {found.length === 1 ? "Update" : "Update all"}
          </Button>
        </Row>
      </Rows>
    )
  if (places.some((place) => isUnderWay(step(place))))
    return (
      <Rows>
        <Row name="Updates">
          <Button size="sm" variant="outline" busy>
            Updating
          </Button>
        </Row>
      </Rows>
    )
  if (waiting.length > 0)
    return (
      <Rows>
        <Row
          name="Updates"
          detail={waiting.length === 1 ? `${waiting[0]?.name} needs you` : `${waiting.length} computers need you`}
        >
          <Button size="sm" variant="outline" onClick={() => show(waiting)}>
            Show
          </Button>
        </Row>
      </Rows>
    )
  return (
    <Rows>
      <Row name="Updates" detail={[...known, ...(check.isSuccess ? [newest] : [])].join(" · ")}>
        <Button size="sm" variant="outline" busy={check.isPending} onClick={() => check.mutate(places)}>
          Check
        </Button>
      </Row>
    </Rows>
  )
}

/** Each looks by itself. One that cannot does not keep the others from it. */
async function checkAll(places: Place[]): Promise<void> {
  const online = places.filter(({ view }) => view.status === "online")
  const answers = await Promise.allSettled(online.map(({ node }) => node.request("update/check", {})))
  const failed = online.filter((_, index) => answers[index]?.status === "rejected")
  if (failed.length > 0) throw new Error(`Could not check ${failed.map(({ name }) => name).join(", ")}`)
}

function ComputerRow({ place, isOnly }: { place: Place; isOnly: boolean }) {
  const { id, name, view } = place
  const online = view.status === "online"
  const { data: account } = useQuery(accountQuery)
  const isControlled = place.isHere ? account?.controlled : account?.devices.find((one) => one.id === id)?.controlled
  const state = stateOf(place)
  const step = useUpdating().step(place)
  const old = tooOld(view) === "computer"
  // On a phone there is no room for more beside Control, which says too that it is connected.
  const detail =
    step && (!old || isUnderWay(step))
      ? wordsOf(place, step)
      : old && step?.is === "found" && view.update?.version && (step.next ?? view.update.next)
        ? `Too old · ${wordsOf(place, step)}`
        : isControlled
          ? online && !place.isHere
            ? ONLY_CONTROLLED
            : `${state} · ${ONLY_CONTROLLED}`
          : state
  return (
    <Row
      icon={<ComputerIcon place={place} size="row" />}
      name={isOnly ? name : <ToComputer place={place} />}
      detail={detail}
    >
      <UpdateMark step={step} />
      {step && !isUnderWay(step) && <UpdatePill place={place} step={step} size="xs" className="relative z-1" />}
      {online && showsDesktop(place) && !isUnderWay(step) && (
        <Control place={place} className={step ? "max-md:hidden" : undefined} />
      )}
      {isOnly ? (
        <ComputerActions place={place} />
      ) : (
        <ChevronRightIcon className="size-4 flex-none text-muted-foreground" />
      )}
    </Row>
  )
}

/** Its name. The whole row is pressed, but for what lies above. */
function ToComputer({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const key = placeKey(place)
  const look =
    "min-w-0 truncate text-left outline-none after:absolute after:inset-0 after:rounded-2xl hover:after:bg-foreground/5 focus-visible:after:ring-2 focus-visible:after:ring-ring active:after:bg-foreground/5"
  return phone ? (
    <Link className={look} to={navigator.href(COMPUTER_SETTINGS, { computerId: key })}>
      {place.name}
    </Link>
  ) : (
    <button
      type="button"
      className={look}
      onClick={() => navigator.openOverlay("settings", { param: computerParam(key), replace: true })}
    >
      {place.name}
    </button>
  )
}

/** Opens its screen in a tab of Global. */
function Control({ place, className }: { place: Place; className?: string | undefined }) {
  const tab = useScreenTab(place)
  if (!tab) return null
  return (
    <Button
      size="sm"
      variant="outline"
      className={`relative z-1 ${className ?? ""}`}
      aria-label={`Control ${place.name}`}
      disabled={tab.isOpening}
      onClick={tab.open}
    >
      Control
    </Button>
  )
}

/** Beside the page's title. */
export function OpenAddComputer() {
  const navigator = useAppNavigator()
  if (useOnlyControlled()) return null
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Add a computer"
      title="Add a computer"
      onClick={() => navigator.openOverlay("computer")}
    >
      <PlusIcon />
    </Button>
  )
}
