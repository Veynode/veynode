import { useQueryClient } from "@tanstack/react-query"
import { MOVES_SINCE, type MoveSent, type Params, type Session } from "@veynode/protocol"
import { toast } from "@veynode/ui"
import { useAtomValue, useSetAtom } from "jotai"

import { nodes, usePlace, usePlaces } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { handOver } from "../../data/hand-over"
import { sessionPages, useAppNavigator } from "../../navigation"
import { computerToast } from "../../shell/ComputerIcon"
import { paramOf } from "../../shell/tab-param"
import { tell } from "../../shell/tell"
import { weightOf } from "../bench/disk/where"
import { namedAgentsQuery } from "../bench/list-queries"
import { computerInWords } from "./folder-name"
import { bringsEnvAtom, installsAtom, type Target, targetAtom } from "./move-choices"
import { PROJECT_STATE } from "./project-query"

/** A computer says of a new chat before the answer comes, but over another line. */
const HEARD_MS = 5000

/** Resolves once a computer has told of the chat, or when it has not for a while. */
function heardOf(sessionId: string): Promise<void> {
  const isThere = () => nodes.view().sessions.some(({ id }) => id === sessionId)
  return new Promise((resolve) => {
    if (isThere()) return resolve()
    const done = () => {
      clearTimeout(late)
      leave()
      resolve()
    }
    const late = setTimeout(done, HEARD_MS)
    // Waits once, and draws nothing.
    // oxlint-disable-next-line no-restricted-properties
    const leave = nodes.subscribe(() => isThere() && done())
  })
}

const sentInWords = ({ done, bytes }: MoveSent): string =>
  done < bytes ? `${weightOf(done)} of ${weightOf(bytes)}` : "Setting it up there"

/** Why a chat cannot go on there, in a few words. */
function whyNot({ view }: Place): string | undefined {
  if (view.status === "outdated") return "Needs an update"
  if (view.status === "locked") return "Locked"
  if (view.status !== "online") return "Not connected"
  if (view.protocol < MOVES_SINCE) return "Needs an update"
  if (view.device === undefined) return "Not in your account"
  return view.agents.length === 0 ? "No agent" : undefined
}
const canTake = (place: Place): boolean => whyNot(place) === undefined

/** Those that `moveTo` has in hand: who presses twice means one move. */
const pressed = new Set<string>()

/** One that is not connected has not said which device it is. */
const isAt = ({ id, view }: Place, device: string): boolean => id === device || view.device === device

type How = Omit<Params<"session/move">, "sessionId" | "to">
type Moment = { isWanted: () => boolean; onGo?: () => void }

/**
 * Has a chat go on at another computer, with what is not committed in its folder. Undefined for a terminal, a side chat
 * and one without a folder, and where there is no other computer. `replace`: from a dialog.
 */
export function useContinue(session: Session | undefined, { replace = false } = {}) {
  const here = usePlace(session?.id ?? "")
  const places = usePlaces()
  const navigator = useAppNavigator()
  const queries = useQueryClient()
  const install = useAtomValue(installsAtom)
  const bringsEnv = useAtomValue(bringsEnvAtom)
  const setTarget = useSetAtom(targetAtom)
  if (session?.agent === undefined || session.parentSessionId !== undefined || session.noFolder) return undefined
  if (session.archivedAt !== undefined) return undefined
  if (here.view.status !== "online" || here.view.protocol < MOVES_SINCE) return undefined
  const others = places.filter(({ node }) => node !== here.node)
  if (others.length === 0) return undefined
  const { id: sessionId, title, wasOn, move: planned } = session
  const isPlanned = planned !== undefined && !planned.failed
  const before = wasOn === undefined || isPlanned ? undefined : others.find((one) => isAt(one, wasOn))
  const isBusy = session.status !== "idle" || session.background === true || session.takeover !== undefined
  /** Where it goes on there, and with which agent, is asked in the dialog. */
  const choose = (place: Place, target?: Target) => {
    setTarget(target && { sessionId, ...target })
    navigator.openOverlay("continue-on", { param: paramOf(sessionId, placeKey(place)), replace })
  }
  /** Shows that it is on its way until the other computer has told of it. `go` gives the chat there. */
  const follow = async (place: Place, go: () => Promise<string | undefined>) => {
    const { tell: say, end } = toast.going(`Moving to ${computerInWords(place)}`, {
      ...computerToast(place),
      detail: title,
    })
    const leave = here.node.subscribe(() => {
      const sent = here.node.view().moves.find((one) => one.sessionId === sessionId)
      if (sent) say(sent.done / sent.bytes, sentInWords(sent))
    })
    const arrive = async () => {
      const id = await go()
      if (id === undefined) return
      await heardOf(id)
      const there = nodes.view().sessions.find((one) => one.id === id)
      // Here too, as the old copy is not put away while something runs in its terminals.
      if (there) handOver(sessionId, id, [session.cwd, there.cwd])
      queries.removeQueries({ queryKey: [PROJECT_STATE] })
      navigator.to(sessionPages.session, { sessionId: id })
    }
    await arrive()
      .catch((error: Error) => tell(error))
      .finally(() => {
        leave()
        end()
      })
  }
  const move = (place: Place, to: string, how: How) =>
    follow(place, async () => (await here.node.request("session/move", { sessionId, to, ...how })).id)
  /**
   * To a folder that the person has chosen, at once. When that cannot take it, or something has to be said or asked first,
   * the dialog comes. `isWanted`: they have not chosen something else meanwhile. `onGo`: it is on its way.
   */
  const moveTo = async (place: Place, target: Target, { isWanted, onGo }: Moment): Promise<void> => {
    const to = place.view.device
    if (to === undefined || pressed.has(sessionId)) return
    pressed.add(sessionId)
    const goThere = async () => {
      const [found, named] = await Promise.all([
        here.node.request("session/places", { sessionId, to, near: target.near }),
        // Not to be known is no reason to ask.
        queries.fetchQuery(namedAgentsQuery(place)).catch(() => []),
      ])
      if (!isWanted()) return
      const { back } = found ?? {}
      // It was in this very folder before, which is as it was then.
      const goesBack = target.into === "copy" && back?.folder === found?.copy && !back?.taken ? back : undefined
      const by = goesBack?.agent ?? session.agent
      if (
        !found ||
        isBusy ||
        found.elsewhere ||
        found.stays.length > 0 ||
        // Also one that is signed out there: the dialog says so.
        !place.view.agents.some(({ id }) => id === by) ||
        named.some(({ id, signedOut }) => id === by && signedOut) ||
        (goesBack ? goesBack.env.length > 0 : target.into === "copy" && found.taken)
      )
        // What has to be said about going back the dialog knows by itself.
        return choose(place, goesBack ? undefined : target)
      const command = goesBack ? goesBack.installs : found.installs
      const env = goesBack || !bringsEnv ? [] : found.env.map((path) => ({ path, is: "new" as const }))
      onGo?.()
      const into = goesBack ? "back" : target.into
      await move(place, to, { near: target.near, into, agent: by, env, install: install && command !== undefined })
    }
    await goThere()
      .catch((error: Error) => tell(error))
      .finally(() => pressed.delete(sessionId))
  }
  return {
    here,
    moveTo,
    places: others,
    canTake,
    whyNot,
    /** What it is at has to end first: then it goes by itself. */
    isBusy,
    choose,
    /** To where it was last, as it was there. Its computer says whether something has to be asked first. */
    back: before && {
      name: `Move back to ${computerInWords(before)}${isBusy ? " when done" : ""}`,
      canStart: canTake(before),
      why: whyNot(before),
      start: () =>
        follow(before, async () => {
          const answer = await here.node.request("session/move_back", { sessionId, install })
          if (answer.is === "asks") choose(before)
          return answer.is === "gone" ? answer.chat : undefined
        }),
    },
    /** `waits`: it goes by itself once what it is at is done. */
    start: async (place: Place, how: How, waits: boolean) => {
      const to = place.view.device
      if (to === undefined) return
      if (waits)
        return void here.node
          .request("session/move_when_done", { sessionId, to, ...how })
          .catch((error: Error) => tell(error))
      await move(place, to, how)
    },
  }
}
