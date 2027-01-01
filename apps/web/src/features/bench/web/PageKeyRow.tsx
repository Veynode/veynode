import { useSyncExternalStore } from "react"

import { TouchKeys, touchKeysOf } from "../../../shell/pad/TouchKeys"
import type { LivePage } from "./page"

/** The key with the logo is the system's there, and no page hears it. */
const ELSEWHERE = touchKeysOf("linux").filter(({ code }) => code !== "MetaLeft")

/** The keys that a phone's keyboard does not have, for a page. `onKeyboard`: as `TouchKeys` has it. */
export function PageKeyRow({ page, onKeyboard }: { page: LivePage; onKeyboard?: (() => void) | undefined }) {
  const { pressed } = page
  const held = useSyncExternalStore(pressed.subscribe, pressed.held, pressed.held)
  return (
    <TouchKeys
      keys={page.isMac ? touchKeysOf("mac") : ELSEWHERE}
      held={held}
      onHold={pressed.hold}
      onPress={pressed.press}
      onDown={pressed.down}
      onKeyboard={onKeyboard}
    />
  )
}
