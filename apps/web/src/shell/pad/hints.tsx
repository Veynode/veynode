import { useAtom } from "jotai"
import { type ReactNode, useEffect, useState } from "react"

import { savedAtom } from "../use-saved"

const SEEN_MS = 4000
const seenAtoms = {
  zoom: savedAtom("desktop-zoom-hint", (saved) => saved === true),
  slide: savedAtom("desktop-slide-hint", (saved) => saved === true),
}

/** On the lower edge of the picture. */
function Hint({ className, children }: { className: string; children: ReactNode }) {
  return (
    <p
      className={`pointer-events-none absolute inset-x-0 bottom-3 mx-auto hidden w-fit animate-in rounded-full bg-black/65 px-3 py-1 text-xs text-white fade-in ${className}`}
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
  return <Hint className="pointer-fine:block">{keys} for the buttons</Hint>
}

/** Once, on the picture: no button says what fingers can do there. */
function OnceHint({ of, className, children }: { of: keyof typeof seenAtoms; className: string; children: ReactNode }) {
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
    <OnceHint of="zoom" className="pointer-coarse:block">
      Pinch to zoom
    </OnceHint>
  )
}

/** Only an upright phone has a trackpad besides, so that a finger on the picture is free for that. */
export function SlideHint() {
  return (
    <OnceHint of="slide" className="pointer-coarse:block sideways:hidden">
      Slide to change space, pinch to zoom
    </OnceHint>
  )
}
