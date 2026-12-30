import type { ChosenIcon } from "@veynode/protocol"
import { defaultColor, paints, type StickerColor, type StickerKind } from "@veynode/ui"

/** What the node keeps are names. One that this version does not know is the usual icon. */
export function lookOf<U extends StickerKind | undefined>(
  icon: ChosenIcon | undefined,
  usual: U,
  usualColor?: StickerColor,
) {
  const kind: StickerKind | U = icon && Object.hasOwn(defaultColor, icon.kind) ? (icon.kind as StickerKind) : usual
  const color = icon?.color && Object.hasOwn(paints, icon.color) ? (icon.color as StickerColor) : usualColor
  return { kind, color }
}
