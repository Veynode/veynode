import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogHeader, DialogTitle } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { openDesktopAtom } from "./shortcuts"

const DRIVER = "https://existential.audio/blackhole/"

/** What a computer needs so that somebody can speak into it from here. */
export const MicrophoneDialog: OverlayComponent = () => {
  const { name = "that computer", microphone } = useAtomValue(openDesktopAtom) ?? {}
  const missing = microphone && "missing" in microphone ? microphone.missing : undefined
  return (
    <>
      <DialogHeader>
        <DialogTitle>Set up the microphone</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-4 text-sm text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">
        {missing === "restart" ? (
          <p>BlackHole is installed. Restart {name}, and the microphone is here.</p>
        ) : missing === "speaker" ? (
          <p>
            {name} plays its sound on BlackHole, which the microphone needs for itself. Choose other speakers there
            under <b>System Settings, Sound, Output</b>, and open this screen again after a minute.
          </p>
        ) : (
          <>
            <p>A Mac lets nobody speak into it from afar without a driver for sound. BlackHole is a free one.</p>
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>
                Install <b>BlackHole 2ch</b> on {name}. It asks for the password of that Mac.
              </li>
              <li>Restart it.</li>
              <li>
                Choose <b>BlackHole 2ch</b> as the microphone in the app that is to hear you.
              </li>
            </ol>
            <Button
              size="lg"
              className="w-full"
              nativeButton={false}
              render={<a href={DRIVER} target="_blank" rel="noreferrer" />}
            >
              Get BlackHole
            </Button>
          </>
        )}
      </div>
    </>
  )
}
