import { Button } from "@veynode/ui"
import { useAtom } from "jotai"
import { type ReactNode, useEffect, useState } from "react"

import { savedAtom } from "../use-saved"

const SEEN_MS = 4000
const seenAtoms = {
  zoom: savedAtom("desktop-zoom-hint", (saved) => saved === true),
  slide: savedAtom("desktop-slide-hint", (saved) => saved === true),
  mouse: savedAtom("tablet-mouse-hint", (saved) => saved === true),
}
const waysAtom = savedAtom("tablet-ways", (saved) => saved === true)

/** On the lower edge of the picture. */
function Hint({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <p
      className={`pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit animate-in rounded-full bg-black/65 px-3 py-1 text-xs text-white fade-in ${className}`}
    >
      {children}
    </p>
  )
}

/** Each time the picture fills the screen: the buttons, and what says it beside them, are gone then. */
export function LeaveHint({ keys }: { keys: string }) {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSeen(true), SEEN_MS)
    return () => clearTimeout(timer)
  }, [])
  if (seen) return undefined
  return <Hint className="hidden pointer-fine:block">{keys} for the buttons</Hint>
}

/** What fingers do on the picture, after the person has changed it. */
export function WayHint({ children }: { children: ReactNode }) {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSeen(true), SEEN_MS)
    return () => clearTimeout(timer)
  }, [])
  if (seen) return undefined
  return <Hint>{children}</Hint>
}

/** Once, on the picture: no button says what fingers can do there. */
function OnceHint({
  of,
  className = "",
  children,
}: {
  of: keyof typeof seenAtoms
  className?: string
  children: ReactNode
}) {
  const [seen, setSeen] = useAtom(seenAtoms[of])
  useEffect(() => {
    if (seen) return
    const timer = setTimeout(() => setSeen(true), SEEN_MS)
    return () => clearTimeout(timer)
  }, [seen, setSeen])
  if (seen) return undefined
  return <Hint className={className}>{children}</Hint>
}

export function ZoomHint() {
  return (
    <OnceHint of="zoom" className="hidden pointer-coarse:block">
      Pinch to zoom
    </OnceHint>
  )
}

/** Only an upright phone has a trackpad besides, so that a finger on the picture is free for that. */
export function SlideHint() {
  return (
    <OnceHint of="slide" className="hidden pointer-coarse:block sideways:hidden">
      Slide to change space, pinch to zoom
    </OnceHint>
  )
}

/** When a mouse or a trackpad comes to a picture that fingers were for: a pinch on it does nothing there. */
export function MouseHint() {
  return <OnceHint of="mouse">Hold Control and scroll to zoom</OnceHint>
}

const WAYS = [
  ["Hold", "Right click"],
  ["Hold, then move", "Drag"],
  ["Pinch", "Zoom"],
] as const

/**
 * On a picture that fingers point at, until the person has read it: that a tap clicks they find by themselves, and
 * nothing says the rest. `hasSpaces`: three fingers do there what they do on a Mac's trackpad.
 */
export function TouchHint({ hasSpaces }: { hasSpaces: boolean }) {
  const [seen, setSeen] = useAtom(waysAtom)
  if (seen) return undefined
  const ways = hasSpaces ? [...WAYS, ["Three fingers", "Windows and spaces"] as const] : WAYS
  return (
    <div className="absolute inset-x-3 bottom-3 mx-auto flex w-fit animate-in items-center gap-6 rounded-xl bg-popover py-3 pr-3 pl-5 text-sm text-popover-foreground shadow-lg fade-in low-writing:hidden">
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {ways.map(([how, does]) => (
          <div key={how}>
            <dt className="font-medium">{how}</dt>
            <dd className="text-muted-foreground">{does}</dd>
          </div>
        ))}
      </dl>
      <Button variant="secondary" onClick={() => setSeen(true)}>
        Got it
      </Button>
    </div>
  )
}
