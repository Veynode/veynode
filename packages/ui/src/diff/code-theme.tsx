import { type ComponentProps, createContext, type CSSProperties, use } from "react"

/** A theme as VS Code has it, for what colours the code. `id`: another one for each state of it. */
export type ThemeSource = { id: string; source: object }
/** `look`: what is around the words. `terminal`: what it says of a terminal, as terminal-themes.css calls it. */
export type CodeTheme = { source: ThemeSource; isDark: boolean; look: CSSProperties; terminal: CSSProperties }

/** A theme may be from anywhere: only a plain colour gets into the page. */
const plain = (color: unknown) => (typeof color === "string" && /^#[\da-f]{3,8}$/i.test(color) ? color : undefined)

const HUES = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"]
const ANSI = [...HUES.map((hue) => `terminal.ansi${hue}`), ...HUES.map((hue) => `terminal.ansiBright${hue}`)]

type Said = {
  type?: string | undefined
  colors?: Record<string, unknown> | undefined
  tokenColors?: readonly object[] | undefined
}

export function codeTheme(id: string, source: Said): CodeTheme {
  const { type, colors = {}, tokenColors = [] } = source
  const isDark = type !== "light"
  // Many a theme says the colour of plain words only here.
  const usual = tokenColors.find((one) => !("scope" in one)) as
    | { settings?: { foreground?: unknown; background?: unknown } }
    | undefined
  const ground = plain(colors["editor.background"]) ?? plain(usual?.settings?.background)
  const words = plain(colors["editor.foreground"]) ?? plain(usual?.settings?.foreground)
  const around = ground ?? (isDark ? "#1e1e1e" : "#ffffff")
  const written = words ?? (isDark ? "#d4d4d4" : "#1f1f1f")
  const behind = plain(colors["terminal.background"])
  // Without all of them they would be of two themes.
  const ansi = ANSI.map((name) => plain(colors[name]))
  return {
    source: { id, source },
    isDark,
    look: {
      "--code-ground": around,
      "--code-words": written,
      "--code-numbers": plain(colors["editorLineNumber.foreground"]),
      "--code-number-now": plain(colors["editorLineNumber.activeForeground"]),
      "--code-caret": plain(colors["editorCursor.foreground"]),
      colorScheme: isDark ? "dark" : "light",
    } as CSSProperties,
    terminal: {
      // One that lets something through has nothing behind it here.
      "--term-bg": behind && (behind.length === 4 || behind.length === 7) ? behind : around,
      "--term-fg": plain(colors["terminal.foreground"]) ?? written,
      "--term-cursor":
        plain(colors["terminalCursor.foreground"]) ?? plain(colors["editorCursor.foreground"]) ?? written,
      ...(ansi.every(Boolean) && Object.fromEntries(ansi.map((color, i) => [`--term-color-${i}`, color]))),
    } as CSSProperties,
  }
}

const CodeThemeContext = createContext<CodeTheme | undefined>(undefined)
/** That of the code here. Undefined: the usual one, light or dark as the page is. */
export const useCodeTheme = () => use(CodeThemeContext)

/** Files in it are in this theme, on its ground. */
export function CodeThemed({ theme, style, ...props }: ComponentProps<"div"> & { theme: CodeTheme | undefined }) {
  return (
    <CodeThemeContext value={theme}>
      <div {...props} data-code-theme={theme && ""} style={{ ...theme?.look, ...style }} />
    </CodeThemeContext>
  )
}
