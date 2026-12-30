import { defaultColor, Sticker, type StickerColor, type StickerKind } from "@veynode/ui"
import { useSyncExternalStore } from "react"

import { nodes } from "../data/node"
import type { Place } from "../data/nodes"
import { colorsOf } from "./computer-colors"
import { lookOf } from "./look"

/** Without a choice a computer looks like what it is, with the mark of its system. */
export const usualComputer = ({ view: { system, form, hasDesktop } }: Place): StickerKind =>
  `${form ?? (hasDesktop === false ? "server" : "desktop")}-${system ?? "any"}`

/** By its id in the account, which is the same on every device. Without an account it is alone. */
const idOf = ({ id, device, view }: Place) => device ?? view.device ?? id ?? ""

const known = new WeakMap<Place[], Map<string, StickerColor>>()
function colorOf(place: Place): StickerColor | undefined {
  const { places } = nodes.view()
  let colors = known.get(places)
  if (!colors) {
    colors = colorsOf(
      places.map((one) => {
        const { icon } = one.view.config
        const { kind, color } = lookOf(icon, usualComputer(one))
        return { id: idOf(one), chosen: icon && (color ?? defaultColor[kind]) }
      }),
    )
    known.set(places, colors)
  }
  return colors.get(idOf(place))
}

/** The color a computer has now: the one the person chose, or else one that no other has. */
export function useComputerColor(place: Place): StickerColor | undefined {
  const read = () => colorOf(place)
  return useSyncExternalStore(nodes.subscribe, read, read)
}

/** What it looks like, wherever it is shown. */
export const useComputerLook = (place: Place): { sticker: StickerKind; color: StickerColor | undefined } => ({
  sticker: lookOf(place.view.config.icon, usualComputer(place)).kind,
  color: useComputerColor(place),
})

/** A computer's icon, wherever it is shown: the one it was given, or the usual one. */
export function ComputerIcon({ place, size }: { place: Place; size: number | "row" }) {
  const { sticker, color } = useComputerLook(place)
  return <Sticker kind={sticker} color={color} size={size} flat={false} />
}
