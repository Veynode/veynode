import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogTitle } from "@veynode/ui"
import { useAtom } from "jotai"

import { IconChoice } from "../../shell/IconChoice"
import { newSpaceAtom } from "./new-space"

/** The icon of a space that is about to be opened, to choose. */
export const NewSpaceIconDialog: OverlayComponent = () => {
  const [space, setSpace] = useAtom(newSpaceAtom)
  return (
    <>
      <DialogTitle>Icon</DialogTitle>
      {/* Without a choice it goes by what is opened in it first. */}
      <IconChoice
        icon={space.icon}
        usual="tabs"
        onChoose={(icon) => setSpace((now) => ({ ...now, icon: icon ?? undefined }))}
      />
    </>
  )
}
