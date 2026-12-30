import { onAndroid } from "@veynode/keyboard/window"
import type { OverlayComponent } from "@veynode/navigation/react"
import type { DesktopSystem } from "@veynode/protocol"
import { DialogHeader, DialogTitle } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { hasMouse } from "../../shell/keys-free"
import { tabletPadAtom, useTablet } from "../../shell/pad/use-tablet"
import { openDesktopAtom } from "./shortcuts"

type Way = [does: string, how: string]

const WAYS: Way[] = [
  ["Move the pointer", "One finger. A fast one goes further"],
  ["Click", "Tap the picture where you want it, or tap the trackpad to click at the pointer"],
  ["Right click", "Tap with two fingers, or press Right click"],
  ["Scroll", "Two fingers, or hold the ball and push it"],
  ["Zoom", "Pinch"],
  ["Hold a key", "Keep the finger on it. A tap on ⌘, ctrl and the like holds it for the next key or click"],
]
/** Where fingers point at the picture itself. */
const ON_TABLET: Way[] = [
  ["Click", "Tap where you want it"],
  ["Right click", "Hold and let go, or tap with two fingers"],
  ["Scroll", "Slide one finger, or two"],
  ["Drag", "Hold, then move"],
  ["Zoom", "Pinch. Then two fingers move the picture"],
  ["Hold a key", "Keep the finger on it. A tap on ⌘, ctrl and the like holds it for the next key or click"],
]
/** Where the picture is a trackpad. */
const AS_PAD: Way[] = [
  ["Move the pointer", "One finger, anywhere. A fast one goes further"],
  ["Click", "Tap anywhere: it clicks at the pointer"],
  ["Right click", "Tap with two fingers"],
  ["Scroll", "Two fingers"],
  ["Drag", "Hold, then move. Or tap and move at once"],
  ["Zoom", "Pinch"],
  ["Hold a key", "Keep the finger on it. A tap on ⌘, ctrl and the like holds it for the next key or click"],
]
/** With the trackpad of a keyboard, or a mouse. */
const WITH_MOUSE: Way[] = [
  ["Zoom", "Hold Control and scroll"],
  ["See the rest", "Move to an edge of the picture"],
]
/** Android keeps this key of a real keyboard, and all that goes with it. */
const KEPT_KEY: Record<DesktopSystem, Way> = {
  mac: ["⌘ of a keyboard", "Android keeps it. Tap ⌘ under the picture, then press the key"],
  windows: ["Windows key", "Android keeps that of a keyboard. Tap win under the picture, then press the key"],
  linux: ["Super key", "Android keeps that of a keyboard. Tap super under the picture, then press the key"],
}
/** What three fingers do on a Mac. */
const ON_MAC: Way[] = [
  ["All windows", "Three fingers up"],
  ["App windows", "Three fingers down"],
  ["Change space", "Three fingers left or right"],
]
const DRAG: Way = ["Drag", "Hold Click and move, tap and move at once, or use three fingers"]
/** What three fingers do depends on it. */
const OWN: Record<DesktopSystem, Way[]> = {
  mac: [
    ["Drag", "Hold Click and move, or tap and move at once"],
    ["Change space", "Slide the picture left or right, or the trackpad with three fingers"],
    ["All windows", "The same, up"],
    ["App windows", "The same, down"],
  ],
  linux: [DRAG],
  windows: [DRAG, ["Change desktop", "Slide the picture left or right"], ["All windows", "Slide the picture up"]],
}

function Ways({ ways }: { ways: Way[] }) {
  return (
    <dl className="divide-y">
      {ways.map(([does, how]) => (
        <div key={does} className="flex gap-4 py-2.5">
          <dt className="w-32 flex-none font-medium">{does}</dt>
          <dd className="text-muted-foreground">{how}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What fingers do on another computer's screen. On its side a phone has no trackpad: there the picture is one. */
export const GuideDialog: OverlayComponent = () => {
  const system = useAtomValue(openDesktopAtom)?.system ?? "mac"
  const isTablet = useTablet()
  const isPad = useAtomValue(tabletPadAtom)
  const onTablet = [
    ...(isPad ? AS_PAD : ON_TABLET),
    ...(system === "mac" ? ON_MAC : []),
    ...(onAndroid(navigator) ? [KEPT_KEY[system]] : []),
  ]
  const pointsToo = isTablet && hasMouse()
  const ways = isTablet ? onTablet : [...WAYS, ...OWN[system]]
  return (
    <>
      <DialogHeader>
        <DialogTitle>How to use</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-5 text-sm">
        <Ways ways={ways} />
        {pointsToo && (
          <div>
            <h3 className="text-xs text-muted-foreground">With a trackpad or a mouse</h3>
            <Ways ways={WITH_MOUSE} />
          </div>
        )}
        <p className="text-muted-foreground">
          {isTablet
            ? isPad
              ? "The button with the arrow lets you tap the picture where you want to click again."
              : "The button with the arrow makes the screen a trackpad, for what is too small to tap."
            : "A phone on its side has no room for the trackpad: there the picture is the trackpad, and a tap clicks at the pointer. A picture that was made larger does not slide: a finger moves the pointer there, and the picture follows."}
        </p>
      </div>
    </>
  )
}
