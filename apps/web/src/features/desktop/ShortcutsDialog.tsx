import type { OverlayComponent } from "@veynode/navigation/react"
import { Actions, DialogHeader, DialogTitle, Keycap, SwitchAction } from "@veynode/ui"
import { useAtom, useAtomValue, useSetAtom } from "jotai"

import { hasMouse } from "../../shell/keys-free"
import { useTablet } from "../../shell/pad/use-tablet"
import { isMac } from "../../shell/shortcuts"
import { Choice, Group } from "./Choice"
import { ContextChoices } from "./ContextChoices"
import { pinchesAtom, sharesClipboardAtom, swapsControlAtom } from "./preferences"
import { MORE_KEYS, openDesktopAtom, type OpenDesktop, pressKeys, recentShortcutsAtom, SHORTCUTS } from "./shortcuts"

const SHORT: Partial<Record<string, string>> = { PageUp: "PgUp", PageDown: "PgDn", Delete: "Del" }

/** What a keyboard would do on the desktop that is open under it. */
export const ShortcutsDialog: OverlayComponent = ({ close }) => {
  const desktop = useAtomValue(openDesktopAtom)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{desktop ? "Shortcuts" : "No desktop is open"}</DialogTitle>
      </DialogHeader>
      {desktop && <Shortcuts desktop={desktop} close={close} />}
    </>
  )
}

function Shortcuts({ desktop, close }: { desktop: OpenDesktop; close: () => void }) {
  const { system, press, chat } = desktop
  const remember = useSetAtom(recentShortcutsAtom)
  return (
    <div className="flex flex-col gap-5">
      {chat && <ContextChoices desktop={desktop} chat={chat} close={close} />}
      <OwnKeyboard desktop={desktop} />
      {SHORTCUTS.map(({ title, shortcuts }) => {
        const own = shortcuts.flatMap((shortcut) => {
          const keys = shortcut[system]
          return keys === undefined ? [] : [{ shortcut, keys }]
        })
        if (own.length === 0) return undefined
        return (
          <Group key={title} title={title}>
            {own.map(({ shortcut, keys }) => (
              <Choice
                key={shortcut.name}
                name={shortcut.name}
                hint={keys}
                onClick={() => {
                  remember(shortcut)
                  pressKeys(keys, press)
                  close()
                }}
              />
            ))}
          </Group>
        )
      })}
      <section>
        <h3 className="mb-2 text-xs text-muted-foreground">Keys</h3>
        <div className="grid grid-cols-6 gap-2 pb-[3px]">
          {MORE_KEYS.map((code) => (
            <Keycap
              key={code}
              className="min-w-0 px-0"
              onClick={() => {
                press([code])
                close()
              }}
            >
              {SHORT[code] ?? code}
            </Keycap>
          ))}
        </div>
      </section>
    </div>
  )
}

/** What the keyboard and the trackpad of this device do there. Fingers have keys of their own under the picture. */
function OwnKeyboard({ desktop: { system, sharesClipboard } }: { desktop: OpenDesktop }) {
  const [shares, setShares] = useAtom(sharesClipboardAtom)
  const [swaps, setSwaps] = useAtom(swapsControlAtom)
  const [pinches, setPinches] = useAtom(pinchesAtom)
  const isTablet = useTablet()
  // A tablet may have a keyboard and nothing that points, which the browser does not tell of.
  if (!hasMouse() && !isTablet) return null
  // As in `useHands`: with a finger as the first pointer, a pinch is the tablet's own.
  const magnifies = matchMedia("(pointer: fine)").matches
  const hasControl = system === "mac" && !isMac()
  if (!sharesClipboard && !hasControl && !magnifies) return null
  return (
    <Group title="Your keyboard and trackpad" className="grid-cols-1">
      <Actions>
        {sharesClipboard && (
          <SwitchAction
            name="Shared clipboard"
            detail="Text copied on one computer pastes on the other"
            checked={shares}
            onChange={setShares}
          />
        )}
        {hasControl && (
          <SwitchAction
            name="Ctrl is ⌘"
            detail="Ctrl+C copies there. The right Ctrl stays Ctrl"
            checked={swaps}
            onChange={setSwaps}
          />
        )}
        {magnifies && (
          <SwitchAction
            name="Pinch to zoom"
            detail="Move to an edge to see more"
            checked={pinches}
            onChange={setPinches}
          />
        )}
      </Actions>
    </Group>
  )
}
