import { Input, Sticker } from "@veynode/ui"
import { useAtom } from "jotai"
import { ChevronDownIcon } from "lucide-react"

import { useAppNavigator } from "../../navigation"
import { lookOf } from "../../shell/look"
import { newSpaceAtom, SPACE_FORM } from "./new-space"

/** The icon and the name of the space that is about to be opened: both can be left as they are. */
export function SpaceName() {
  const navigator = useAppNavigator()
  const [space, setSpace] = useAtom(newSpaceAtom)
  return (
    <div data-slot="space-name">
      <button type="button" aria-label="Icon" onClick={() => navigator.openOverlay("new-space-icon")}>
        <Sticker {...lookOf(space.icon, "tabs")} size={24} />
        <ChevronDownIcon />
      </button>
      <Input
        form={SPACE_FORM}
        aria-label="Name"
        placeholder="Name (optional)"
        maxLength={200}
        autoComplete="off"
        enterKeyHint="go"
        value={space.title}
        onChange={(e) => setSpace((now) => ({ ...now, title: e.target.value }))}
      />
    </div>
  )
}
