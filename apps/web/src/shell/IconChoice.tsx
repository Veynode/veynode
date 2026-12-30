import type { ChosenIcon } from "@veynode/protocol"
import {
  Button,
  Card,
  colorChoices,
  defaultColor,
  paints,
  Sticker,
  type StickerColor,
  type StickerKind,
} from "@veynode/ui"
import type { ReactNode } from "react"

import { lookOf } from "./look"

/** The stickers there are to choose from. Those of the app's own places are not among them. */
const KINDS: Partial<Record<StickerKind, string>> = {
  folder: "Folder",
  terminal: "Terminal",
  laptop: "Laptop",
  monitor: "Monitor",
  server: "Server",
  cpu: "Chip",
  cloud: "Cloud",
  doc: "Document",
  table: "Table",
  picture: "Picture",
  calendar: "Calendar",
  cards: "Cards",
  book: "Book",
  palette: "Palette",
  film: "Film",
  phone: "Phone",
  rocket: "Rocket",
  chart: "Chart",
  gauge: "Gauge",
  flask: "Flask",
  bug: "Bug",
  wrench: "Wrench",
  shield: "Shield",
  gamepad: "Gamepad",
}
/** What a computer can be, of any system. */
export const COMPUTERS: typeof KINDS = {
  laptop: "Laptop",
  monitor: "Monitor",
  mini: "Mini computer",
  server: "Server",
  vm: "Virtual machine",
  cloud: "Cloud",
}

/** The shapes of a Mac. Described, not named after Apple's products. */
export const MACS: typeof KINDS = {
  apple: "Mac",
  "macbook-pro": "Mac laptop",
  "macbook-air": "Thin Mac laptop",
  "mac-mini": "Small Mac",
  "mac-studio": "Tall small Mac",
}

/**
 * Computes the stored `ChosenIcon` (or `null` for default) when a user picks a shape or color independently.
 * Leaving `kind` empty (`""`) keeps the auto-detected shape while overriding only color; leaving `color` undefined
 * keeps the auto-assigned color while overriding only shape. Picking the automatic shape or color clears that choice.
 * Where the automatic one is not known (`usualVaries`), picking the chosen one again does.
 */
export function nextIndependentIcon(
  current: ChosenIcon | undefined,
  change: { kind?: StickerKind | undefined; color?: StickerColor | undefined },
  defaults: { usual: StickerKind | undefined; usualColor?: StickerColor | undefined; usualVaries?: boolean },
): ChosenIcon | null {
  const knownKind =
    current?.kind && Object.hasOwn(defaultColor, current.kind) ? (current.kind as StickerKind) : undefined
  const knownColor =
    current?.color && Object.hasOwn(paints, current.color) ? (current.color as StickerColor) : undefined
  let nextKind = "kind" in change ? change.kind : knownKind
  let nextColor = "color" in change ? change.color : knownColor
  if (defaults.usualVaries) {
    if ("kind" in change && change.kind === knownKind) nextKind = undefined
    if ("color" in change && change.color === knownColor) nextColor = undefined
  } else {
    if (nextKind === defaults.usual) nextKind = undefined
    // Only a picked color: a chosen one stays as the shape changes, though it is the automatic one just now.
    if ("color" in change && nextColor === defaults.usualColor) nextColor = undefined
  }
  if (nextKind === undefined && nextColor === undefined) return null
  return { kind: nextKind ?? "", ...(nextColor !== undefined && { color: nextColor }) }
}

/**
 * An icon to choose, and its color. `usual` is the one without a choice, which is told as null: undefined where that is
 * no sticker, but an agent's mark, which has no color to choose. `usualVaries`: it is another one elsewhere, so that
 * choosing it is a choice too. `usualColor`: the one without a chosen color, never the chosen one. `independent`: shape and
 * color override defaults independently. What is automatic has a dot, and choosing it goes back to it: `mark` draws it
 * where `usual` is no sticker.
 */
export function IconChoice(props: {
  icon: ChosenIcon | undefined
  kinds?: typeof KINDS
  usual: StickerKind | undefined
  usualVaries?: boolean
  usualColor?: StickerColor | undefined
  independent?: boolean
  mark?: ReactNode
  onChoose: (icon: ChosenIcon | null) => void
}) {
  const { kinds = KINDS, usual, usualVaries = false, usualColor, independent = false, mark, onChoose } = props
  const look = lookOf(props.icon, usual, independent ? usualColor : undefined)
  const { kind } = look
  const color = independent ? look.color : (look.color ?? (props.icon ? undefined : usualColor))
  const chosenKind =
    props.icon?.kind && Object.hasOwn(defaultColor, props.icon.kind) ? (props.icon.kind as StickerKind) : undefined
  const chosenColor =
    props.icon?.color && Object.hasOwn(paints, props.icon.color) ? (props.icon.color as StickerColor) : undefined

  const pickKind = (each: StickerKind) => {
    if (independent) onChoose(nextIndependentIcon(props.icon, { kind: each }, { usual, usualColor, usualVaries }))
    else onChoose(each === usual ? null : { kind: each, color })
  }
  const pickColor = (each: StickerColor) => {
    if (independent) onChoose(nextIndependentIcon(props.icon, { color: each }, { usual, usualColor, usualVaries }))
    else if (kind !== undefined) onChoose({ kind, color: each })
  }

  const activeKind = usualVaries && independent ? chosenKind : kind
  const shownColor =
    usualVaries && independent ? chosenColor : kind !== undefined ? (color ?? defaultColor[kind]) : undefined
  // Not where it is another one elsewhere: nobody knows it yet.
  const automatic = usualVaries ? undefined : { kind: usual, color: independent ? usualColor : undefined }
  // The usual one that is not among them comes first, in the place of one that says nearly the same.
  const isApart = !independent && (usual === undefined || !Object.hasOwn(kinds, usual))
  const spare: StickerKind = usual === undefined ? "terminal" : "cards"
  const shown = (Object.entries(kinds) as [StickerKind, string][]).filter(
    ([each]) => !isApart || each !== spare || chosenKind === spare,
  )

  return (
    <div className="flex flex-col gap-3">
      <Grid label="Icon">
        {isApart && (
          <Choice name="Default" chosen={kind === usual} automatic onChoose={() => onChoose(null)}>
            {usual === undefined ? mark : <Sticker kind={usual} color={kind === usual ? color : undefined} size={32} />}
          </Choice>
        )}
        {shown.map(([each, name]) => (
          <Choice
            key={each}
            name={name}
            chosen={activeKind === each}
            automatic={automatic?.kind === each}
            onChoose={() => pickKind(each)}
          >
            <Sticker kind={each} color={color} size={32} />
          </Choice>
        ))}
      </Grid>
      <Grid label="Color">
        {colorChoices.map((each) => (
          <Choice
            key={each}
            name={each}
            chosen={each === shownColor}
            automatic={automatic?.color === each}
            onChoose={kind !== undefined || independent ? () => pickColor(each) : undefined}
          >
            <span
              className="size-6 rounded-full dark:ring-1 dark:ring-foreground/30"
              style={{ background: paints[each][0] }}
            />
          </Choice>
        ))}
      </Grid>
    </div>
  )
}

function Grid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Card role="group" aria-label={label} size="sm" className="grid grid-cols-6 gap-1 p-2">
      {children}
    </Card>
  )
}

/** `automatic`: it is this one without a choice. */
function Choice(props: {
  name: string
  chosen: boolean
  automatic: boolean
  onChoose: (() => void) | undefined
  children: ReactNode
}) {
  const name = props.automatic ? `${props.name}, automatic` : props.name
  return (
    <Button
      variant="ghost"
      aria-label={name}
      aria-pressed={props.chosen}
      title={name}
      disabled={!props.onChoose}
      onClick={props.onChoose}
      className="relative px-0 capitalize [--control:48px] aria-pressed:bg-foreground/12"
    >
      {props.children}
      {props.automatic && <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-foreground/60" />}
    </Button>
  )
}
