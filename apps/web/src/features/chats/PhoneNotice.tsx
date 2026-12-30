import { useQuery } from "@tanstack/react-query"
import { Button, Notice, SidebarFooter } from "@veynode/ui"
import { useAtom, useAtomValue } from "jotai"
import { SmartphoneIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { useAppNavigator } from "../../navigation"
import { accountQuery } from "../../shell/account"
import { installOffered, installWay } from "../../shell/install"
import { COMES } from "../../shell/later"
import { InstallNotice } from "./InstallNotice"
import { phoneOffered } from "./phone-offered"

/**
 * Under the list, until the person has their phone here too, or does not want it. Settings, Account has the same. On a
 * tablet the app for its own Home Screen comes first: only there an iPad can tell that an agent waits.
 */
export function PhoneNotice() {
  const navigator = useAppNavigator()
  const [, setOffered] = useAtom(phoneOffered)
  const [way] = useState(installWay)
  const wasInstallOffered = useAtomValue(installOffered)
  // The gateway is not asked each time somebody comes back to the page.
  const { data: account, isPending } = useQuery({ ...accountQuery, staleTime: Infinity, refetchOnWindowFocus: false })
  const hasAnother = account?.devices.some(({ id, kind }) => kind === "browser" && id !== account.here) ?? false
  useEffect(() => {
    if (hasAnother) setOffered(true)
  }, [hasAnother, setOffered])
  if ((way === "ios" || way === "android") && !wasInstallOffered) return <InstallNotice />
  if (isPending) return <i hidden {...COMES} />
  if (account === undefined || account?.controlled || hasAnother) return null
  return (
    <SidebarFooter className="flex-none px-2 pb-2 group-data-[collapsible=icon]:hidden">
      <Notice>
        <SmartphoneIcon className="size-4 flex-none" />
        <span className="min-w-0 flex-1 truncate font-medium">Your phone</span>
        <Button size="sm" variant="outline" onClick={() => navigator.openOverlay("phone")}>
          Set up
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          className="-ml-1 text-muted-foreground hover:text-foreground"
          aria-label="Do not offer this"
          onClick={() => setOffered(true)}
        >
          <XIcon className="size-3.5" />
        </Button>
      </Notice>
    </SidebarFooter>
  )
}
