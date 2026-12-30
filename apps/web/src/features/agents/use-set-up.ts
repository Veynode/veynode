import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { ProjectAbout, PromptContent, Setup } from "@veynode/protocol"
import { useAtom } from "jotai"
import { useState } from "react"

import { madeUuid, useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { aboutQuery, canSetUp, deviceOf, knownAbout } from "./about-project"
import { computerInWords, folderName } from "./folder-name"
import { bringsEnvAtom, installsAtom } from "./move-choices"
import { haveQuery, placeForQuery } from "./queries"

type At = { place: Place; path: string }

const isOnline = ({ place }: At) => place.view.status === "online"
const identityOf = ({ roots, within, fromHome }: ProjectAbout) => ({ roots, within, fromHome })

/** The files, as they are called in a sentence. */
export const envInWords = (env: string[]): string => (env.length === 1 ? folderName(env[0]!) : "env files")

/**
 * Brings the project in a folder of another computer to `to`, which does not have it, and begins a chat there that waits
 * for it. `missing`: that folder. Undefined: there is nothing to bring.
 */
export function useSetUp(to: Place, missing: At | undefined, { isAsked = true } = {}) {
  const queries = useQueryClient()
  const { places } = useNodes()
  // Asked for once more, it is the same time.
  const [id, setId] = useState(madeUuid)
  const [chosen, setChosen] = useState<string>()
  const [under, setUnder] = useState<string>()
  const [bringsChanges, setBringsChanges] = useState(true)
  const [bringsEnv, setBringsEnv] = useAtom(bringsEnvAtom)
  const [installs, setInstalls] = useAtom(installsAtom)
  const asks = isAsked && missing !== undefined
  const own = useQuery({
    ...aboutQuery(missing?.place ?? to, missing?.path ?? ""),
    enabled: asks && isOnline(missing),
  })
  const ownAbout = own.data ?? (missing && knownAbout(missing.place, missing.path))
  const others = places.filter((one) => one !== missing?.place && one.node !== to.node && canSetUp(one, to))
  const { data: have } = useQuery({
    ...haveQuery(
      others.filter(({ view }) => view.status === "online"),
      ownAbout && identityOf(ownAbout),
    ),
    enabled: asks && ownAbout !== undefined,
  })
  const sources: At[] = missing
    ? [
        missing,
        ...others.flatMap((place) => {
          const path = have?.[placeKey(place)]
          return path === undefined ? [] : [{ place, path }]
        }),
      ]
    : []
  const from = sources.find(({ place }) => placeKey(place) === chosen) ?? sources.find(isOnline) ?? missing
  const isOther = from !== undefined && from !== missing
  const other = useQuery({
    ...aboutQuery(from?.place ?? to, from?.path ?? ""),
    enabled: asks && isOther && isOnline(from),
  })
  const about = isOther ? (other.data ?? undefined) : ownAbout
  const { data: there } = useQuery({
    ...placeForQuery(to, { name: about?.name ?? "", fromHome: about?.fromHome, under }),
    enabled: asks && about !== undefined,
  })
  if (!missing || !from) return undefined
  const { error } = isOther ? other : own
  const name = about?.name ?? folderName(missing.path)
  const isAway = !isOnline(from)
  const whatComes = (one: ProjectAbout) => ({
    changes: bringsChanges && one.changes > 0,
    env: bringsEnv && one.env.length > 0,
    install: installs && one.installs !== undefined,
  })
  return {
    name,
    from,
    sources,
    about,
    /** Where it comes, once that computer has said it. */
    folder: there?.folder,
    /** It comes once that computer is back. */
    isAway,
    error: about ? undefined : error,
    choices: { under, setUnder, bringsChanges, setBringsChanges, bringsEnv, setBringsEnv, installs, setInstalls },
    chooseFrom: (place: Place) => setChosen(placeKey(place)),
    /** Until its computer has answered: what the card will say. */
    drawn: (): Setup => {
      const comes = about && whatComes(about)
      const kinds = [
        "project" as const,
        ...(comes?.env ? ["env" as const] : []),
        ...(comes?.install ? ["install" as const] : []),
      ]
      return {
        ...{
          id,
          project: name,
          folder: there?.folder ?? "",
          from: from.place.name,
          is: "going",
          startedAt: Date.now(),
        },
        steps: kinds.map((kind, i) => ({ kind, is: i === 0 ? "going" : "next" })),
      }
    },
    /** The chat that waits for it. */
    start: async (agent: string, first?: { prompt: PromptContent[]; id: string }): Promise<string> => {
      const what = about ?? (isAway ? undefined : await queries.fetchQuery(aboutQuery(from.place, from.path)))
      const device = deviceOf(from.place)
      if (!what || device === undefined) throw new Error(`${name} cannot come from ${computerInWords(from.place)} now`)
      const sessionId = await to.node.setUp({
        ...{ id, from: device, path: what.path, within: what.within, name: what.name, fromHome: what.fromHome },
        ...{ under, agent, ...whatComes(what), ...(first && { prompt: first.prompt, promptId: first.id }) },
      })
      setId(madeUuid())
      return sessionId
    },
  }
}

export type SetsUpThere = NonNullable<ReturnType<typeof useSetUp>>
