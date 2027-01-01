import { onAndroid } from "@veynode/keyboard/window"
import { GATEWAY } from "@veynode/protocol"
import { Button, Terminal } from "@veynode/ui"
import { useState } from "react"

/** The same for every gateway: it is the program that is installed, and that is in one place. */
export const INSTALL = `curl -fsSL ${GATEWAY}/install.sh |`
/** In PowerShell, which every Windows has. */
export const INSTALL_WINDOWS = `irm ${GATEWAY}/install.ps1 | iex`

/** The page of Veynode there, which also a phone can open. */
const STORE = "https://apps.microsoft.com/detail/9N4Q3KRLMJ65"

/** With pictures, for whoever has never used a terminal. */
const GUIDE = "https://veynode.com/install"

/** The system whose steps are shown one by one on the website. */
export type Guide = "mac" | "linux" | "windows"

/** For the one line that Macs and Linux share. A phone or a tablet is not what gets it, though Android is a Linux. */
export const unixGuide = (): Guide => (/Linux/.test(navigator.userAgent) && !onAndroid(navigator) ? "linux" : "mac")

export const GuideLink = ({ guide }: { guide: Guide }) => (
  <a
    href={`${GUIDE}#${guide}`}
    target="_blank"
    rel="noreferrer"
    className="flex-none text-sm underline-offset-4 hover:underline"
  >
    Step by step
  </a>
)

type StoreButtonProps = { className?: string; children?: string }

export const StoreButton = ({
  className = "w-full",
  children = "Get it from the Microsoft Store",
}: StoreButtonProps) => (
  <Button
    size="lg"
    className={className}
    nativeButton={false}
    render={<a href={STORE} target="_blank" rel="noreferrer" />}
  >
    {children}
  </Button>
)

type OtherWayProps = { wantsLine: boolean; onChange: (wantsLine: boolean) => void; className?: string }

/** Between the two ways for Windows. */
export const OtherWay = ({ wantsLine, onChange, className = "w-full" }: OtherWayProps) => (
  <Button variant="ghost" className={`text-muted-foreground ${className}`} onClick={() => onChange(!wantsLine)}>
    Use {wantsLine ? "the Microsoft Store" : "PowerShell"} instead
  </Button>
)

type StepProps = { what: string; command?: string | undefined; guide?: Guide }

const Step = ({ what, command, guide }: StepProps) => (
  <>
    <div className="flex items-baseline justify-between gap-3 px-3 text-sm text-muted-foreground">
      <p className="min-w-0">{what}</p>
      {guide && <GuideLink guide={guide} />}
    </div>
    {command === undefined ? <StoreButton /> : <Terminal command={command} output="" oneLine />}
  </>
)

/** From the Store it has to be opened once: only then does it run. */
function OnWindows() {
  const [wantsLine, setWantsLine] = useState(false)
  return (
    <>
      <Step
        what={wantsLine ? "On Windows, in PowerShell" : "On Windows, install and open it"}
        command={wantsLine ? INSTALL_WINDOWS : undefined}
        guide="windows"
      />
      <OtherWay wantsLine={wantsLine} onChange={setWantsLine} />
    </>
  )
}

/**
 * How this computer gets Veynode. `onlyStart`: how it starts again. In development `vn` may be an installed one, which
 * this page does not ask.
 */
export function InstallSteps({ onlyStart = false }: { onlyStart?: boolean }) {
  if (import.meta.env.DEV || onlyStart)
    return (
      <div className="flex w-full flex-col gap-1.5">
        <Step
          what={onlyStart ? "Run this in a terminal" : "Run this in a terminal, and leave it open"}
          command={import.meta.env.DEV ? "bun run dev:node" : "vn"}
        />
      </div>
    )
  return (
    <ul className="flex w-full flex-col gap-4">
      <li className="flex flex-col gap-1.5">
        <Step what="On a Mac or Linux, in a terminal" command={`${INSTALL} sh`} guide={unixGuide()} />
      </li>
      <li className="flex flex-col gap-1.5">
        <OnWindows />
      </li>
    </ul>
  )
}
