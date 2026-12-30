import { Button, Notice, SidebarFooter } from "@veynode/ui"
import { useAtomValue, useSetAtom } from "jotai"
import { XIcon } from "lucide-react"
import { useState } from "react"

import { useAppNavigator } from "../../navigation"
import { askToInstall, installOffer, installOffered, installWay } from "../../shell/install"
import { Logo } from "../../shell/Logo"

/** Over the foot of the list on a phone or an iPad, until the person has seen how, or does not want it. Settings, Appearance has the same. */
export function InstallNotice() {
  const navigator = useAppNavigator()
  const offer = useAtomValue(installOffer)
  const ask = useSetAtom(askToInstall)
  const setOffered = useSetAtom(installOffered)
  const [way] = useState(installWay)
  const add = async () => {
    // Where the browser can be asked, its own question is enough.
    if (!offer) return navigator.openOverlay("install")
    await ask()
    // After a no too: Settings still has it.
    setOffered(true)
  }
  // A narrow window on a computer is no phone.
  if (way !== "ios" && way !== "android") return null
  return (
    <SidebarFooter className="flex-none px-2 pb-[calc(8px+var(--foot))] group-data-[collapsible=icon]:hidden">
      <Notice>
        <Logo size={28} />
        <span className="min-w-0 flex-1 truncate font-medium">Get the app</span>
        <Button size="sm" variant="outline" onClick={() => void add()}>
          Add
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          className="-mr-2 -ml-1.5"
          aria-label="Do not offer this"
          onClick={() => setOffered(true)}
        >
          <XIcon />
        </Button>
      </Notice>
    </SidebarFooter>
  )
}
