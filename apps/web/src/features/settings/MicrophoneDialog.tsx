import { useMutation, useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle, toast } from "@veynode/ui"
import type { ReactNode } from "react"

import type { Place } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { microphoneQuery, useChangeMicrophone } from "../../shell/microphone"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"

const BLACKHOLE = {
  system: "macOS",
  name: "BlackHole",
  by: "a free driver by Existential Audio",
  url: "https://existential.audio/blackhole/",
  confirm: "macOS asks for the password of that Mac, and its sound stops for a moment.",
}
/** Its maker asks that it is said whose it is, and that it is donationware. */
const CABLE: typeof BLACKHOLE = {
  system: "Windows",
  name: "VB-CABLE",
  by: "donationware by VB-Audio, all participations are welcome",
  url: "https://vb-audio.com/Cable/",
  confirm: "Windows asks whether you allow it. If you see no question, look in the taskbar.",
}

/** What a computer needs so that somebody can speak into it from another device: installs it, and removes it again. */
export const MicrophoneDialog: OverlayComponent = ({ overlay }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  return place ? <OfComputer place={place} /> : <Missing>{missing}</Missing>
}

function OfComputer({ place }: { place: Place }) {
  const { name, isHere } = place
  // The person may do it by hand meanwhile.
  const { data: microphone } = useQuery({ ...microphoneQuery(place), refetchInterval: 3000 })
  const change = useChangeMicrophone(place)
  const settings = useMutation(nodeMutation("microphone/settings", place.node))
  const driver = place.view.system === "windows" ? CABLE : BLACKHOLE
  const missing = microphone && "missing" in microphone ? microphone.missing : undefined
  const device = microphone && "device" in microphone ? microphone.device : undefined
  const isRemoving = change.isPending && change.variables.step === "remove"
  const remove = () =>
    change.mutate({ step: "remove" }, { onSuccess: () => toast.done(`${driver.name} is removed`, { detail: name }) })
  const head = (description: ReactNode) => (
    <DialogHeader>
      <DialogTitle className="line-clamp-2 wrap-anywhere">Microphone of {name}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  )
  /** It waits for somebody at that computer, which may be another one. */
  const waiting = change.isPending && (
    <p role="status" className="text-sm">
      {isHere ? "Confirm it in the window that comes up." : `Confirm it on the screen of ${name}.`} {driver.confirm}
    </p>
  )
  const removal = (
    <Button variant="outline" size="lg" busy={isRemoving} disabled={change.isPending} onClick={remove}>
      Remove {driver.name}
    </Button>
  )
  if (device !== undefined || isRemoving)
    return (
      <>
        {head(
          isRemoving ? (
            `${driver.name} is being removed.`
          ) : (
            <>
              It is ready. Turn the microphone on under Sound when you control this computer, and choose{" "}
              <b className="font-medium text-foreground">{device}</b> as the microphone in the app there that is to hear
              you.
            </>
          ),
        )}
        {waiting || (
          <p className="text-sm text-muted-foreground">
            Other apps on that computer that use {driver.name} lose it too when you remove it.
          </p>
        )}
        {removal}
      </>
    )
  if (missing === "speaker")
    return (
      <>
        {head(
          `${driver.name} is installed, but ${driver.system} plays all sound on it, so you hear nothing there. Choose your speakers again as the output.`,
        )}
        {waiting}
        <Button size="lg" busy={settings.isPending} onClick={() => settings.mutate({})}>
          {isHere ? "Open sound settings" : "Open sound settings there"}
        </Button>
        {removal}
      </>
    )
  if (missing === "restart")
    return (
      <>
        {head(`${driver.name} is installed, but ${driver.system} does not know it yet.`)}
        {waiting}
        <Button size="lg" busy={change.isPending} onClick={() => change.mutate({ step: "load" })}>
          Turn it on
        </Button>
      </>
    )
  if (missing !== "driver") return head("Looking…")
  return (
    <>
      {head(
        <>
          To hear you from another device, {driver.system} needs{" "}
          <a href={driver.url} target="_blank" rel="noreferrer" className="underline underline-offset-3">
            {driver.name}
          </a>
          , {driver.by}. Veynode gets it from there and installs it. You can remove it here again.
        </>,
      )}
      {waiting}
      <DialogAnswers>
        <Button size="lg" busy={change.isPending} onClick={() => change.mutate({ step: "install" })}>
          Install
        </Button>
      </DialogAnswers>
    </>
  )
}
