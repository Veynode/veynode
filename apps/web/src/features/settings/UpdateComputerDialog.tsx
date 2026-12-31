import { type OverlayComponent, useStackState } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle, Terminal } from "@veynode/ui"
import { CheckIcon } from "lucide-react"
import type { ReactNode } from "react"

import { type Place, tooOld } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { Missing } from "../../shell/Missing"
import { UpdateMark } from "../../shell/UpdateMark"
import { isUnderWay, type Step, upToDate, useUpdating, wordsOf } from "../../shell/updating"
import { usePlaceOf } from "../../shell/use-place-of"
import { Row, Rows } from "./Rows"
import { ONCE_BY_HAND, whyByHand } from "./updates"

/** What only the person can answer or do before a computer updates, and live progress while it updates. */
export const UpdateComputerDialog: OverlayComponent = ({ overlay, close }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  const { step: stepOf, start } = useUpdating()
  const hasList = useStackState().overlays.some(({ id }) => id === "update")
  if (!place) return <Missing>{missing}</Missing>
  const step = stepOf(place)
  const go = (anyway: boolean) => {
    if (hasList) {
      close()
      void start([place], { anyway, isListed: true })
    } else {
      void start([place], { anyway, inPlace: true })
    }
  }
  return <Question place={place} step={step} onGo={go} />
}

function Question({ place, step, onGo }: { place: Place; step: Step | undefined; onGo: (anyway: boolean) => void }) {
  const { name, view } = place
  const { version, fromStore } = view.update ?? {}
  const next = (step?.is === "found" ? step.next : undefined) ?? view.update?.next
  if (!step)
    return (
      <>
        <DialogHeader>
          <DialogTitle className="line-clamp-2 wrap-anywhere">{name} is up to date</DialogTitle>
        </DialogHeader>
        <Rows>
          <Row
            icon={<ComputerIcon place={place} size="row" />}
            name={name}
            detail={view.update && upToDate(view.update)}
          >
            <CheckIcon aria-hidden className="size-5 text-(--done)" />
          </Row>
        </Rows>
      </>
    )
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
      if (!step.how)
        return (
          <>
            <Head title={title}>{ONCE_BY_HAND}</Head>
            <Terminal command="npm install -g @veynode/cli && vn restart" output="" />
          </>
        )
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
    case "found": {
      const old = tooOld(view) === "computer"
      const waits = view.status === "online" && view.config.autoUpdate
      return (
        <>
          <Head title={`Update ${name}`}>
            {old
              ? "Veynode on this computer is too old for this page and needs to be updated."
              : waits
                ? "Without this, it updates by itself once nobody and no agent has used it for ten minutes."
                : "A newer version of Veynode is available for this computer."}
          </Head>
          <Rows>
            <Row icon={<ComputerIcon place={place} size="row" />} name={name} detail={wordsOf(place, step)} />
          </Rows>
          <DialogAnswers>
            <Button size="lg" onClick={() => onGo(false)}>
              Update now
            </Button>
          </DialogAnswers>
        </>
      )
    }
    default:
      return (
        <>
          <Head title={`Updating ${name}`}>
            {isUnderWay(step) ? "You can close this dialog while the update finishes." : wordsOf(place, step)}
          </Head>
          <Rows>
            <Row icon={<ComputerIcon place={place} size="row" />} name={name} detail={wordsOf(place, step)}>
              <UpdateMark step={step} />
            </Row>
          </Rows>
        </>
      )
  }
}

const Head = ({ title, children }: { title: string; children: ReactNode }) => (
  <DialogHeader>
    <DialogTitle className="line-clamp-2 wrap-anywhere">{title}</DialogTitle>
    <DialogDescription>{children}</DialogDescription>
  </DialogHeader>
)
