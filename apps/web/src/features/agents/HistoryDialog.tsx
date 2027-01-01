import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogHeader, DialogScroll, DialogTitle, SearchInput, Spinner } from "@veynode/ui"
import { useMemo, useState } from "react"

import { OWN, type Place } from "../../data/nodes"
import { Missing } from "../../shell/Missing"
import { useFocusesUnasked } from "../../shell/keys-free"
import { usePlaceOf } from "../../shell/use-place-of"
import { useRowAction, useRowChoice } from "../../shell/use-row-choice"
import { PastChats, useImport, usePastChats } from "./PastChats"

const PAGE = 50
/** The node tells no more than these. A search finds the others. */
const MOST = 5000

/** All the chats an agent has from elsewhere. The overlay is about `<agent>`, or `<agent>:<another computer>`. */
export const HistoryDialog: OverlayComponent = ({ overlay, close }) => {
  const [agent = "", computer = OWN] = (overlay.param ?? "").split(":")
  const { place, missing } = usePlaceOf(computer)
  return place ? <History place={place} agent={agent} close={close} /> : <Missing>{missing}</Missing>
}

function History({ place, agent, close }: { place: Place; agent: string; close: () => void }) {
  const focuses = useFocusesUnasked()
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(PAGE)
  const { found, error, retry } = usePastChats(place, agent, limit, query)
  /** Also while the agent is still telling: what it tells next may end at the same row, and then nobody asks again. */
  const goesOn = found !== undefined && ((found.more && limit < MOST) || found.reading)
  const name = place.view.agents.find(({ id }) => id === agent)?.name ?? "this agent"
  const { choose, importing } = useImport(place, agent, close)
  const ids = useMemo(() => found?.sessions.map(({ id }) => id) ?? [], [found?.sessions])
  const onChoose = useRowAction(choose)
  const { field, forget, ...rows } = useRowChoice("Earlier chats", ids, (id) => importing === undefined && choose(id))
  return (
    <div className="flex min-h-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle className="truncate">Earlier chats of {name}</DialogTitle>
      </DialogHeader>
      <SearchInput
        label="Search by title or folder"
        className="z-10"
        autoFocus={focuses}
        value={query}
        {...field}
        onChange={(e) => {
          setQuery(e.target.value)
          setLimit(PAGE)
          forget()
        }}
      />
      {/* It scrolls away behind the field. Other words start from the top. */}
      <DialogScroll
        key={query}
        data-tall=""
        className="-mt-11 scroll-pt-11 px-3 pt-11 in-data-[slot=dialog-body]:flex-1 in-data-[slot=dialog-content]:h-[min(28.75rem,50dvh+2.75rem)]"
      >
        {error !== undefined ? (
          <div className="flex flex-col items-start gap-2 px-3 py-2">
            <p role="alert" className="text-sm wrap-anywhere text-destructive">
              {error}
            </p>
            {retry && (
              <Button size="sm" variant="outline" onClick={retry}>
                Try again
              </Button>
            )}
          </div>
        ) : !found || (found.reading && found.sessions.length === 0) ? (
          <div className="grid h-full place-items-center">
            <Spinner />
          </div>
        ) : found.sessions.length === 0 ? (
          <p className="grid h-full place-items-center text-sm text-muted-foreground">
            {query ? "No chat matches" : "There are no other chats"}
          </p>
        ) : (
          <>
            <PastChats
              {...rows}
              place={place}
              chats={found.sessions}
              importing={importing}
              onChoose={onChoose}
              // It is told all of them again, so each time twice as many.
              onNearEnd={() => goesOn && setLimit(Math.min(limit * 2, MOST))}
            />
            {goesOn && <Spinner className="mx-auto my-3" />}
          </>
        )}
      </DialogScroll>
    </div>
  )
}
