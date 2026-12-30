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

type Keyed = Pick<Place, "id" | "device" | "name" | "view">

/**
 * What the color of each goes by, in their order. The fingerprint of its system, so that it survives remove, re-add and
 * renames. Cloned machines and two nodes on one have the same: those go by what the account knows them by.
 */
export function colorKeysOf(places: Keyed[]): string[] {
  const seen = new Set<string>()
  const shared = new Set<string>()
  for (const { view } of places)
    if (view.machineHash) (seen.has(view.machineHash) ? shared : seen).add(view.machineHash)
  return places.map(({ id, device, name, view }) => {
    const hash = view.machineHash && !shared.has(view.machineHash) ? view.machineHash : undefined
    return hash || device || view.device || id || view.name || name
  })
}

const chosenColor = ({ view }: Keyed) => lookOf(view.config.icon, undefined).color

// By node: a place is another one whenever something of it changes, and one may still be drawn from before.
const known = new WeakMap<Place[], Map<Place["node"], StickerColor>>()
function colorOf(place: Place): StickerColor | undefined {
  const chosen = chosenColor(place)
  if (chosen) return chosen
  const { places } = nodes.view()
  let colors = known.get(places)
  if (!colors) {
    const keys = colorKeysOf(places)
    const byKey = colorsOf(places.map((one, i) => ({ id: keys[i]!, chosen: chosenColor(one) })))
    colors = new Map(places.map((one, i) => [one.node, byKey.get(keys[i]!)!]))
    known.set(places, colors)
  }
  return colors.get(place.node)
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
