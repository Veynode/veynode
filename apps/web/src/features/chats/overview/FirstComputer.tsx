import { useQuery } from "@tanstack/react-query"
import { Button, Collapsible, Spinner, Tabs, TabsContent } from "@veynode/ui"
import { useEffect, useEffectEvent } from "react"

import { type Place, showsDesktop } from "../../../data/nodes"
import { screenQuery } from "../../../data/queries"
import { AddOptions, Code, CopyLine, OptionsTrigger, StoreSteps, Waits, WayTabs } from "../../../shell/AddComputer"
import { GuideLink, OtherWay, StoreButton, unixGuide } from "../../../shell/InstallSteps"
import { useAddComputer, type Way } from "../../../shell/use-add-computer"
import type { First } from "./use-first-computer"
import "./first-computer.css"

/** One that has joined and does not answer, or takes long for its picture, is shown as it is. */
const ANSWER_MS = 10_000
/** As long as the slowest of first-computer.css. */
const LEAVE_MS = 1400

/**
 * Where the first computer will be: a dark screen with what is to be done there, in the same place and as large. Once the
 * computer is there, its picture is under this, and this fades.
 */
export function FirstComputer({ place, adds, onChange }: First) {
  const adding = useAddComputer({ one: true })
  const { way, setWay, hasLine, isInStore, wantsLine, setWantsLine, failure, waits, onCopied } = adding
  const line = adding.lines[way]
  const leaves = adds === "leaves"
  const end = useEffectEvent(() => onChange(undefined))
  useEffect(() => {
    if (!leaves) return
    const timer = setTimeout(end, LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaves])
  return (
    <section
      data-slot="first-computer"
      aria-label="Add your computer"
      data-over={place ? "" : undefined}
      data-leaves={leaves ? "" : undefined}
      inert={leaves}
    >
      {place && !leaves && <Arrival place={place} onReady={() => onChange("leaves")} />}
      <Tabs value={way} onValueChange={(value) => setWay(value as Way)} className="gap-0">
        <div data-part="dark">
          <div data-part="window">
            <div data-part="bar">
              <i />
              <i />
              <i />
              <b>{!hasLine ? "Microsoft Store" : TITLES[way]}</b>
            </div>
            <TabsContent value={way} data-part="inside">
              {hasLine ? (
                <Code line={line} onCopied={onCopied} prompt={PROMPTS[way]} />
              ) : (
                <StoreSteps email={adding.email} />
              )}
              {place ? (
                <div role="status" data-part="news">
                  <Spinner />
                  <span>
                    <b>{place.name}</b> is in your account. Connecting to it.
                  </span>
                </div>
              ) : !hasLine ? null : failure !== undefined ? (
                <div role="alert" data-part="news">
                  <p>{failure}</p>
                </div>
              ) : (
                waits && (
                  <div role="status" data-part="news">
                    <Spinner />
                    <Waits for={waits} />
                  </div>
                )
              )}
            </TabsContent>
          </div>
        </div>
        <h2>Add your computer</h2>
        <Collapsible data-part="controls">
          <WayTabs />
          {!hasLine ? (
            <StoreButton className="">Open Microsoft Store</StoreButton>
          ) : failure !== undefined ? (
            <Button size="lg" disabled={adding.isFetching} onClick={adding.retry}>
              Try again
            </Button>
          ) : (
            <CopyLine line={line} onCopied={onCopied}>
              {way === "agent" ? "Copy prompt" : "Copy command"}
            </CopyLine>
          )}
          <div data-part="more">
            {hasLine && <OptionsTrigger />}
            {hasLine && way !== "agent" && <GuideLink guide={way === "windows" ? "windows" : unixGuide()} />}
            {way === "windows" && isInStore && <OtherWay className="" wantsLine={wantsLine} onChange={setWantsLine} />}
          </div>
          {hasLine && <AddOptions {...adding.options} />}
        </Collapsible>
      </Tabs>
    </section>
  )
}

const TITLES: Record<Way, string> = { unix: "Terminal", windows: "PowerShell", agent: "Your coding agent" }

const PROMPTS: Record<Way, string | undefined> = { unix: "$", windows: "PS>", agent: undefined }

/** Waits for the computer that has joined, and for the picture of its screen. */
function Arrival({ place, onReady }: { place: Place; onReady: () => void }) {
  const { status, understood } = place.view
  const { data, isError } = useQuery(screenQuery(place, true))
  const isReady = status === "online" && understood && (data !== undefined || isError || !showsDesktop(place))
  const ready = useEffectEvent(onReady)
  useEffect(() => {
    const timer = setTimeout(ready, isReady ? 0 : ANSWER_MS)
    return () => clearTimeout(timer)
  }, [isReady])
  return null
}
