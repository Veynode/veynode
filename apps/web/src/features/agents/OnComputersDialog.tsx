import { useQueries, useQuery } from "@tanstack/react-query"
import { type OverlayComponent, useMode } from "@veynode/navigation/react"
import {
  Actions,
  Button,
  DialogScroll,
  DialogSubject,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  Spinner,
} from "@veynode/ui"
import { useEffect, useRef, useState } from "react"

import { useAnySession, usePlace, usePlaces } from "../../data/node"
import { type Place, placeKey, tooOld } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { useAppNavigator } from "../../navigation"
import { FolderIcon } from "../../shell/FolderIcon"
import { Missing } from "../../shell/Missing"
import { tell } from "../../shell/tell"
import { UpdateMark } from "../../shell/UpdateMark"
import { UpdatePill } from "../../shell/UpdatePill"
import { isUnderWay, useUpdateSteps } from "../../shell/update-state"
import { useSessionOf } from "../../shell/use-session-of"
import { computerName, folderName, ON_COMPUTERS } from "./folder-name"
import { canSay, onComputersQuery } from "./project-query"
import { newestFor, type Standing, standingsTo } from "./project-state"
import { awayWords, ownWords, wordsOf } from "./project-words"
import { namedAgentsQuery } from "../bench/list-queries"
import { canSetUp, tooOldToSetUp } from "./about-project"
import { useSessionLink } from "./session-link"
import { useContinue } from "./use-continue"
import { envInWords, useSetUp } from "./use-set-up"

/** Nobody waits for the card to do something else. */
const WAIT_MS = 15_000

/** How far the project in a folder is on each computer. The address names a session in the folder, as for `folder`. */
export const OnComputersDialog: OverlayComponent = ({ overlay, close }) => {
  const { session, missing } = useSessionOf(overlay)
  const here = usePlace(session?.id ?? "")
  const places = usePlaces()
  const updateStepOf = useUpdateSteps()
  const phone = useMode() === "stack"
  const path = session?.cwd
  const { data, error } = useQuery({
    ...onComputersQuery(places, here, path ?? "", WAIT_MS),
    enabled: path !== undefined && canSay(here),
  })
  // Who is signed in to what on those it could be set up on.
  const named = useQueries({
    queries: places.map((place) => ({ ...namedAgentsQuery(place), enabled: canSetUp(here, place) })),
  })
  if (path === undefined) return <Missing>{missing}</Missing>
  const own = placeKey(here)
  const seen = Object.fromEntries(
    Object.entries(data?.seen ?? {}).filter(([key]) => places.some((one) => placeKey(one) === key && canSay(one))),
  )
  const mine = seen[own]
  const standings = mine ? standingsTo(seen, own) : {}
  const [newest, ...rivals] = mine ? newestFor(seen, own) : []
  const waits = canSay(here) && data === undefined && !error
  const wordsFor = (place: Place): string => {
    const key = placeKey(place)
    if (tooOld(place.view) === "computer") return "Too old for this page"
    if (place.view.status !== "online") return awayWords(data?.known[key])
    if (!canSay(place)) return "Cannot say: Veynode is older there"
    if (waits) return "Looking"
    if (key === own && mine) {
      const apart = Object.values(standings).filter(({ is }) => is === "both")
      // With several there is no one number: each of them says its own.
      const next: Standing | undefined =
        newest !== undefined && rivals.length === 0 ? standings[newest] : apart.length === 1 ? apart[0] : undefined
      return ownWords(mine.state, { ahead: next?.behind, behind: next?.ahead })
    }
    if (data === null) return key === own ? "Not in a Git repository with a commit" : "Cannot be compared"
    if (data?.absent.includes(key)) {
      if (tooOldToSetUp(here, place) === place) return "Not on this computer. To set it up, update Veynode there"
      const by = canSetUp(here, place) ? agentFor(place, session?.agent) : undefined
      const theirs = named[places.indexOf(place)]?.data
      return by && theirs?.some((one) => one.id === by.id && one.signedOut)
        ? `Not on this computer. ${by.name} is not signed in there`
        : "Not on this computer"
    }
    const there = seen[key]
    return there && mine
      ? wordsOf(there.state, standings[key]!, mine.state, phone ? here.name : "here")
      : "Cannot say now"
  }
  return (
    <>
      <DialogSubject
        icon={<FolderIcon place={here} path={path} size={32} />}
        name={folderName(path)}
        place={ON_COMPUTERS}
      />
      <DialogScroll>
        <Actions isRead>
          {places.map((place) => {
            const key = placeKey(place)
            const isNewest = key === newest && rivals.length === 0
            const updateStep = updateStepOf(place)
            return (
              <div role="listitem" key={key}>
                <Item size="sm">
                  <ItemMedia variant="icon">
                    <ComputerIcon place={place} size="row" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{computerName(place)}</ItemTitle>
                    <span data-slot="item-description" className="text-muted-foreground">
                      {wordsFor(place)}
                    </span>
                    {isNewest && <ChatName id={seen[key]!.state.chat} />}
                  </ItemContent>
                  {updateStep &&
                    (isUnderWay(updateStep) ? (
                      <UpdateMark step={updateStep} />
                    ) : (
                      <UpdatePill place={place} step={updateStep} size="xs" />
                    ))}
                  {isNewest && (
                    <MoveHere
                      id={seen[key]!.state.chat}
                      here={here}
                      path={path}
                      label={phone ? `To ${here.name}` : "Move here"}
                      close={close}
                    />
                  )}
                  {data?.absent.includes(key) && key !== own && canSetUp(here, place) && (
                    <SetUpThere place={place} here={here} path={path} agent={session?.agent} close={close} />
                  )}
                  {key === own && !phone && <span className="text-muted-foreground">Here</span>}
                </Item>
              </div>
            )
          })}
        </Actions>
      </DialogScroll>
    </>
  )
}

/** Which chat would go along. */
function ChatName({ id }: { id: string | undefined }) {
  const chat = useAnySession(id ?? "")
  return chat ? (
    <span data-slot="item-description" className="text-muted-foreground">
      {chat.title}
    </span>
  ) : null
}

/** The one that goes on there: the chat's own, where that computer has it. */
const agentFor = ({ view }: Place, own: string | undefined) =>
  view.agents.find(({ id }) => id === own) ?? view.agents[0]

type SetUpThereProps = { place: Place; here: Place; path: string; agent: string | undefined; close: () => void }

/** Brings it there as it was chosen last, and leads to the chat that waits for it. */
function SetUpThere({ place, here, path, agent, close }: SetUpThereProps) {
  const setUp = useSetUp(place, { place: here, path })
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const [isStarting, setStarting] = useState(false)
  const start = async () => {
    setStarting(true)
    try {
      const sessionId = await setUp!.start(agentFor(place, agent)!.id)
      close()
      navigator.navigate(linkTo(sessionId))
    } catch (error) {
      tell(error as Error)
    }
    setStarting(false)
  }
  const { about, choices } = setUp ?? {}
  return (
    <>
      {about && about.env.length > 0 && choices?.bringsEnv && (
        <span className="text-muted-foreground">With {envInWords(about.env)}</span>
      )}
      <Button size="sm" disabled={isStarting} onClick={() => void start()}>
        {isStarting && <Spinner />}
        Set up
      </Button>
    </>
  )
}

type MoveHereProps = { id: string | undefined; here: Place; path: string; label: string; close: () => void }

function MoveHere({ id, here, path, label, close }: MoveHereProps) {
  const move = useContinue(useAnySession(id ?? ""), { replace: true })
  const [isAsking, setAsking] = useState(false)
  const isThere = useRef(true)
  useEffect(() => {
    isThere.current = true
    return () => void (isThere.current = false)
  }, [])
  if (!move?.canTake(here)) return null
  return (
    <Button
      size="sm"
      disabled={isAsking}
      onClick={() => {
        setAsking(true)
        void move
          .moveTo(here, { near: path, into: "copy" }, { isWanted: () => isThere.current, onGo: close })
          .finally(() => setAsking(false))
      }}
    >
      {isAsking && <Spinner />}
      <span className="max-w-32 truncate">{label}</span>
    </Button>
  )
}
