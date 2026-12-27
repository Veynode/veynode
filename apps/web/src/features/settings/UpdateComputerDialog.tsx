import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle, Terminal } from "@veynode/ui"
import type { ReactNode } from "react"

import type { Place } from "../../data/nodes"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"
import { ONCE_BY_HAND, whyByHand } from "./updates"
import { type Step, upToDate, useUpdating, wordsOf } from "./updating"

/** What only the person can answer or do before a computer updates. */
export const UpdateComputerDialog: OverlayComponent = ({ overlay, close }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  const { step: stepOf, start } = useUpdating()
  if (!place) return <Missing>{missing}</Missing>
  const step = stepOf(place)
  // How it goes on is in the row of the computer.
  const go = (anyway: boolean) => {
    close()
    void start([place], { anyway })
  }
  return <Question place={place} step={step} onGo={go} />
}

function Question({ place, step, onGo }: { place: Place; step: Step | undefined; onGo: (anyway: boolean) => void }) {
  const { name, view } = place
  const { version, next, fromStore } = view.update ?? {}
  if (!step) return <Head title={`${name} is up to date`}>{view.update && upToDate(view.update)}</Head>
  switch (step.is) {
    case "breaks":
      return (
        <>
          <Head title={`Stop and update ${name}?`}>
            {fromStore && "All terminals there end. "}This stops what is still at work there:
          </Head>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm wrap-anywhere">
            {step.chats.map(({ sessionId, title }) => (
              <li key={sessionId}>{title}</li>
            ))}
          </ul>
          <DialogAnswers>
            <Button variant="destructive" size="lg" onClick={() => onGo(true)}>
              Stop and update
            </Button>
          </DialogAnswers>
        </>
      )
    case "failed":
      return (
        <>
          <Head title={`${name} was not updated`}>
            {step.isBack ? `${next} did not start, so ${version} runs again.` : `${next} could not be installed.`}
          </Head>
          <p className="line-clamp-6 text-sm wrap-anywhere whitespace-pre-wrap">{step.why}</p>
          <DialogAnswers>
            <Button size="lg" onClick={() => onGo(false)}>
              Try again
            </Button>
          </DialogAnswers>
        </>
      )
    case "byHand": {
      const title = `Update ${name} by hand`
      if (!step.how) return <Head title={title}>{ONCE_BY_HAND}</Head>
      const { why, command, inPowerShell } = step.how
      const isInTerminal = why === "terminal"
      return (
        <>
          <Head title={title}>
            {whyByHand[why]} Run this there{isInTerminal ? ", then end it with Ctrl+C and start it again:" : ":"}
          </Head>
          <Terminal command={isInTerminal ? command : `${command}${inPowerShell ? ";" : " &&"} vn restart`} output="" />
        </>
      )
    }
    // After a reload nobody knows any more what it would stop.
    case "found":
      return (
        <>
          <Head title={`Update ${name}?`}>{wordsOf(place, step)}</Head>
          <DialogAnswers>
            <Button size="lg" onClick={() => onGo(false)}>
              Update
            </Button>
          </DialogAnswers>
        </>
      )
    default:
      return <Head title={`Updating ${name}`}>{wordsOf(place, step)}</Head>
  }
}

const Head = ({ title, children }: { title: string; children: ReactNode }) => (
  <DialogHeader>
    <DialogTitle className="line-clamp-2 wrap-anywhere">{title}</DialogTitle>
    <DialogDescription>{children}</DialogDescription>
  </DialogHeader>
)
