import { LaptopIcon } from "lucide-react"

import { useNodes } from "../../../data/node"
import { ComputerIcon } from "../../../shell/ComputerIcon"

/** The icon of the computer another chat is on. One whose chat is deleted by now is known by its name. */
export function ComputerOf({ chat: { id, name } }: { chat: { id: string; name: string } }) {
  const { places } = useNodes()
  const place = places.find(({ node }) => node.has(id)) ?? places.find((one) => one.name === name)
  return place ? <ComputerIcon place={place} size={20} /> : <LaptopIcon aria-hidden />
}
