import { expect, test } from "bun:test"

import { codeTheme } from "./code-theme"

const HUES = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"]
const ansi = Object.fromEntries(
  HUES.flatMap((hue, i) => [
    [`terminal.ansi${hue}`, `#00000${i}`],
    [`terminal.ansiBright${hue}`, `#11111${i}`],
  ]),
)

test("a terminal has all 16 colours of a theme or none, and never a ground one can see through", () => {
  const colors = { "editor.background": "#222222", "terminal.background": "#33333300", ...ansi }
  expect(codeTheme("a", { colors }).terminal).toMatchObject({
    "--term-bg": "#222222",
    "--term-color-1": "#000001",
    "--term-color-15": "#111117",
  })
  expect(codeTheme("b", { colors: { ...colors, "terminal.ansiRed": undefined } }).terminal).not.toHaveProperty(
    "--term-color-2",
  )
})
