import { defaultColor, paints, Sticker, type StickerColor, type StickerKind, type Thing } from "@veynode/ui"
import { useSyncExternalStore } from "react"

import { nodes } from "../data/node"
import type { Place } from "../data/nodes"
import { colorsOf } from "./computer-colors"
import { lookOf } from "./look"

const TOAST_COMPUTER =
  /^(apple|macbook-(pro|air)|mac-(mini|studio)|cloud|laptop|monitor|mini|server|vm|(laptop|desktop|mini|server|cloud)-(mac|windows|linux|any))$/

/** Without a choice a computer looks like its specific Mac model, or its form with the mark of its system. */
export const usualComputer = ({ view: { system, form, macModel, hasDesktop } }: Pick<Place, "view">): StickerKind =>
  form !== "cloud" && macModel
    ? macModel
    : `${form ?? (hasDesktop === false ? "server" : "desktop")}-${system ?? "any"}`

/** Prefer the local OS machine fingerprint so colors survive remove/re-add and renames, falling back to account id/name. */
export const colorKeyOf = ({ id, device, name, view }: Pick<Place, "id" | "device" | "name" | "view">) =>
  view.machineHash || device || view.device || id || view.name || name

const known = new WeakMap<Place[], Map<string, StickerColor>>()
function colorOf(place: Place): StickerColor | undefined {
  const { places } = nodes.view()
  let colors = known.get(places)
  if (!colors) {
    colors = colorsOf(
      places.map((one) => ({ id: colorKeyOf(one), chosen: lookOf(one.view.config.icon, usualComputer(one)).color })),
    )
    known.set(places, colors)
  }
  return colors.get(colorKeyOf(place)) ?? lookOf(place.view.config.icon, usualComputer(place)).color
}

const paintOfLook = (sticker: StickerKind, color: StickerColor | undefined): string =>
  paints[color ?? defaultColor[sticker]][0]

const toastOfLook = (sticker: StickerKind, color: StickerColor | undefined) => ({
  sticker: (TOAST_COMPUTER.test(sticker) ? sticker : "desktop-any") as Thing,
  color,
})

/** The color a computer has now: the one the person chose, or else one assigned from its stable machine fingerprint. */
export function useComputerColor(place: Place): StickerColor | undefined {
  const read = () => colorOf(place)
  return useSyncExternalStore(nodes.subscribe, read, read)
}

/** What it looks like, wherever it is shown. */
export const useComputerLook = (place: Place): { sticker: StickerKind; color: StickerColor | undefined } => ({
  sticker: lookOf(place.view.config.icon, usualComputer(place)).kind,
  color: useComputerColor(place),
})

/** Primary hex color of a computer's resolved sticker paint, for non-hook callers like tab tints and mentions. */
export const computerPaint = (place: Place): string =>
  paintOfLook(lookOf(place.view.config.icon, usualComputer(place)).kind, colorOf(place))

/** Reactive primary hex color of a computer's resolved sticker paint, for subtle accents. */
export function useComputerPaint(place: Place): string {
  const { sticker, color } = useComputerLook(place)
  return paintOfLook(sticker, color)
}

/** Sticker and color formatted for `toast.*` calls about a computer. */
export const computerToast = (place: Place) =>
  toastOfLook(lookOf(place.view.config.icon, usualComputer(place)).kind, colorOf(place))

/** Reactive sticker and color formatted for `toast.*` calls about a computer. */
export function useComputerToast(place: Place) {
  const { sticker, color } = useComputerLook(place)
  return toastOfLook(sticker, color)
}

/** A computer's icon, wherever it is shown: the one it was given, or the usual one. */
export function ComputerIcon({ place, size }: { place: Place; size: number | "row" }) {
  const { sticker, color } = useComputerLook(place)
  return <Sticker kind={sticker} color={color} size={size} flat={false} />
}
