import { ChevronDownIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

/** Of a sticker that is a `Thing`. */
export const THING = 112

type ThingProps = {
  /** Which one it is: another one drops into its place. */
  id: string
  name: string
  /** It was chosen just now, by a page that begins anew with it. */
  lands?: boolean | undefined
  children: ReactNode
}

/** What a picker has chosen, as large as a thing on a desk, with its name under it. What it stands in says how it looks. */
export function Thing({ id, name, lands = false, children }: ThingProps) {
  const [now, setNow] = useState({ id, lands })
  if (now.id !== id) setNow({ id, lands: true })
  return (
    <>
      <span key={id} data-slot="thing" data-lands={now.lands ? "" : undefined}>
        {children}
      </span>
      <span data-slot="thing-name">
        <span className="truncate">{name}</span>
        <ChevronDownIcon />
      </span>
    </>
  )
}
