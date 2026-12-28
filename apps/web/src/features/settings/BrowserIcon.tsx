import { OWN_ENGINE } from "@veynode/protocol"
import { GlobeIcon } from "lucide-react"

import { Logo } from "../../shell/Logo"
import { BROWSER_LOGOS } from "./browser-logos"

/** A browser's own logo. A newer node may know one that is not here. */
export function BrowserIcon({ id }: { id: string }) {
  if (id === OWN_ENGINE)
    return (
      <span aria-hidden className="flex-none">
        <Logo size={16} />
      </span>
    )
  const logo = BROWSER_LOGOS[id]
  if (!logo) return <GlobeIcon />
  // As a picture: the ids of the gradients in one do not meet those in another.
  return <img src={`data:image/svg+xml,${encodeURIComponent(logo)}`} alt="" className="size-4 flex-none" />
}
