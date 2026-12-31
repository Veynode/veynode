import { EDITORS_SINCE } from "@veynode/protocol"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
  PageRow,
  RadioGroup,
  RadioGroupItem,
  Switch,
} from "@veynode/ui"
import { useAtom } from "jotai"
import {
  AppWindowIcon,
  GaugeIcon,
  KeyboardIcon,
  MonitorIcon,
  MoonIcon,
  PaintBucketIcon,
  PaletteIcon,
  PanelLeftIcon,
  SunIcon,
} from "lucide-react"

import { useNode } from "../../data/node"
import { useAppNavigator } from "../../navigation"
import { installWay, isIos } from "../../shell/install"
import {
  type Accent,
  accentAtom,
  accents,
  pageSpaceAtom,
  type Palette,
  paletteAtom,
  palettes,
  type Theme,
  themeAtom,
} from "../../shell/theme"
import { EditorRows } from "./EditorRows"
import { Row, Rows } from "./Rows"
import { TerminalRows } from "./TerminalRows"

const themes = [
  { theme: "system", name: "System", icon: MonitorIcon },
  { theme: "light", name: "Light", icon: SunIcon },
  { theme: "dark", name: "Dark", icon: MoonIcon },
] as const

const nameOf = (colour: Accent | Palette) => colour.charAt(0).toUpperCase() + colour.slice(1)

/** How Veynode looks in this browser, and its files and terminals everywhere. */
export function Appearance() {
  const stack = useAppNavigator()
  const { status, protocol } = useNode()
  const [chosenTheme, setTheme] = useAtom(themeAtom)
  const [chosenAccent, setAccent] = useAtom(accentAtom)
  const [chosenPalette, setPalette] = useAtom(paletteAtom)
  const [pageSpace, setPageSpace] = useAtom(pageSpaceAtom)
  return (
    <div className="flex flex-col gap-4">
      <RadioGroup aria-label="Appearance" value={chosenTheme} onValueChange={(theme: Theme) => setTheme(theme)}>
        <Rows>
          {themes.map(({ theme, name, icon: Icon }) => (
            <div key={theme} role="listitem">
              <Item size="sm" render={<label />}>
                <ItemMedia variant="icon">
                  <Icon />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{name}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <RadioGroupItem value={theme} />
                </ItemActions>
              </Item>
            </div>
          ))}
        </Rows>
      </RadioGroup>
      <Rows>
        <Row icon={<PaintBucketIcon />} name="Background">
          <RadioGroup
            aria-label="Background"
            className="flex w-auto gap-2.5"
            value={chosenPalette}
            onValueChange={(palette: Palette) => setPalette(palette)}
          >
            {palettes.map((palette) => (
              <RadioGroupItem
                key={palette}
                value={palette}
                data-swatch={palette}
                aria-label={nameOf(palette)}
                title={nameOf(palette)}
              />
            ))}
          </RadioGroup>
        </Row>
        <Row icon={<PaletteIcon />} name="Color">
          <RadioGroup
            aria-label="Color"
            className="flex w-auto gap-2.5"
            value={chosenAccent}
            onValueChange={(accent: Accent) => setAccent(accent)}
          >
            {accents.map((accent) => (
              <RadioGroupItem
                key={accent}
                value={accent}
                data-accent={accent}
                aria-label={nameOf(accent)}
                title={nameOf(accent)}
              />
            ))}
          </RadioGroup>
        </Row>
      </Rows>
      {/* A phone's page has all of its screen. */}
      <div className="max-md:hidden">
        <Rows>
          <div role="listitem">
            <Item size="sm" render={<label />}>
              <ItemMedia variant="icon">
                <PanelLeftIcon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Space around the page</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Switch checked={pageSpace} onCheckedChange={(to) => setPageSpace(to)} />
              </ItemActions>
            </Item>
          </div>
        </Rows>
      </div>
      {status === "online" && (
        <>
          {protocol >= EDITORS_SINCE && <EditorRows />}
          <TerminalRows />
        </>
      )}
      {installWay() && (
        <Rows>
          <PageRow
            icon={<AppWindowIcon />}
            name="Install as an app"
            value={undefined}
            onClick={() => stack.openOverlay("install")}
          />
        </Rows>
      )}
      {isIos(navigator) && (
        <Rows>
          <PageRow
            icon={<GaugeIcon />}
            name="120 frames a second"
            value={undefined}
            onClick={() => stack.openOverlay("smooth")}
          />
        </Rows>
      )}
      {/* A phone has no keys to press. */}
      <div className="pointer-coarse:hidden">
        <Rows>
          <PageRow
            icon={<KeyboardIcon />}
            name="Keyboard shortcuts"
            value={undefined}
            onClick={() => stack.openOverlay("shortcuts")}
          />
        </Rows>
      </div>
    </div>
  )
}
