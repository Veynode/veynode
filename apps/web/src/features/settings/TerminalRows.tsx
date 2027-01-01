import { useMutation } from "@tanstack/react-query"
import { EDITORS_SINCE, TERMINAL_THEMES, type TerminalConfig } from "@veynode/protocol"
import { KNOWN_THEMES } from "@veynode/ui/code-themes"
import { ALargeSmallIcon, FileCogIcon, SquareTerminalIcon, TypeIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import { useNode } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { useTerminalTheme } from "../../shell/editor-theme"
import { terminalLook } from "../../shell/terminal-look"
import { Choice } from "./Choice"
import { OwnThemesRow, useOwnThemes } from "./EditorRows"
import { Row, Rows } from "./Rows"

const SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 24]
/** The one that comes with Veynode, and those people have. */
const FONTS = [
  "JetBrains Mono",
  "Cascadia Code",
  "Consolas",
  "Courier New",
  "DejaVu Sans Mono",
  "Fira Code",
  "Hack",
  "IBM Plex Mono",
  "Iosevka",
  "Menlo",
  "MesloLGS NF",
  "Monaco",
  "SF Mono",
  "Source Code Pro",
  "Ubuntu Mono",
]

/** A page cannot ask which fonts there are. But one that is not there leaves the letters as they were. */
function fontsHere(): string[] {
  const context = document.createElement("canvas").getContext("2d")!
  const widthIn = (font: string) => {
    context.font = `40px ${font}`
    return context.measureText("mmmiiiWWW").width
  }
  const without = widthIn("serif")
  return FONTS.filter((name, i) => i === 0 || widthIn(`"${name}", serif`) !== without)
}

/** How terminals look, on every device: it is in this computer's `config.json`, which one can also write in. */
export function TerminalRows() {
  const { config, protocol } = useNode()
  const { terminal, problem } = config
  const [fonts] = useState(fontsHere)
  const { theme, fontFamily, fontSize } = terminal
  const { mutate } = useMutation(nodeMutation("config/set"))
  const set = (change: Partial<TerminalConfig>) => mutate({ terminal: change })
  return (
    <div className="flex flex-col gap-2">
      <Rows>
        {protocol < EDITORS_SINCE ? (
          <Row icon={<SquareTerminalIcon />} name="Terminal theme">
            <Choice
              label="Terminal theme"
              value={theme}
              options={TERMINAL_THEMES}
              onChoose={(theme) => set({ theme })}
            />
          </Row>
        ) : (
          <ThemeRows theme={theme} onChoose={(theme) => set({ theme })} />
        )}
        <Row icon={<TypeIcon />} name="Terminal font">
          <Choice
            label="Terminal font"
            value={fontFamily}
            options={fonts}
            onChoose={(fontFamily) => set({ fontFamily })}
          />
        </Row>
        <Row icon={<ALargeSmallIcon />} name="Terminal text size">
          <Choice
            label="Terminal text size"
            value={fontSize}
            options={SIZES}
            onChoose={(fontSize) => set({ fontSize })}
          />
        </Row>
        {problem && <Row icon={<FileCogIcon />} name="config.json" problem="Has a mistake" reason={problem} />}
      </Rows>
      <TerminalPreview terminal={terminal} />
    </div>
  )
}

/** Those for files are for terminals too. */
function ThemeRows({ theme, onChoose }: { theme: string; onChoose: (theme: string) => void }) {
  const own = useOwnThemes()
  const { problem } = useTerminalTheme()
  return (
    <>
      <Row
        icon={<SquareTerminalIcon />}
        name="Terminal theme"
        problem={problem !== undefined && "Cannot be used"}
        reason={problem}
      >
        <Choice
          label="Terminal theme"
          value={theme}
          options={[...TERMINAL_THEMES, ...own, ...KNOWN_THEMES]}
          onChoose={onChoose}
        />
      </Row>
      <OwnThemesRow />
    </>
  )
}

/** One of the colours that a program can write in. */
const In = ({ color, children }: { color: number; children: ReactNode }) => (
  <span style={{ color: `var(--term-color-${color})` }}>{children}</span>
)

const Typed = ({ children }: { children?: ReactNode }) => (
  <>
    <In color={4}>~</In> <In color={2}>❯</In> {children}
  </>
)

const ALL = Array.from({ length: 16 }, (_, i) => i)

/** The first commit of Git (2005), a sandwich (xkcd 149) and WOPR (WarGames, 1983). */
function TerminalPreview({ terminal }: { terminal: TerminalConfig }) {
  const { style, ...look } = terminalLook(terminal, useTerminalTheme().theme)
  return (
    <div
      {...look}
      role="img"
      aria-label="Preview of the terminal"
      className="overflow-hidden rounded-xl border px-4 py-3 break-words whitespace-pre-wrap not-dark:[--background:#fff]"
      style={{
        ...style,
        background: "var(--term-bg)",
        color: "var(--term-fg)",
        font: "var(--term-font-size)/var(--term-row-height) var(--term-font-family)",
      }}
    >
      <div>
        <Typed>git log --oneline --reverse | head -1</Typed>
      </div>
      <div>
        <In color={3}>e83c5163</In> Initial revision of &quot;git&quot;, the information manager from hell
      </div>
      <div>
        <Typed>make me a sandwich</Typed>
      </div>
      <div>
        <In color={1}>What? Make it yourself.</In>
      </div>
      <div>
        <Typed>sudo make me a sandwich</Typed>
      </div>
      <div>
        <In color={2}>Okay.</In>
      </div>
      <div>
        <Typed>ssh joshua@wopr</Typed>
      </div>
      <div>
        <In color={6}>GREETINGS PROFESSOR FALKEN. SHALL WE PLAY A GAME?</In>
      </div>
      <div>
        <Typed />
        <span
          className="inline-block h-[1.15em] w-[1ch] align-text-bottom"
          style={{ background: "var(--term-cursor)" }}
        />
      </div>
      <div className="mt-2 grid w-fit grid-cols-8">
        {ALL.map((color) => (
          <span key={color} className="h-3 w-6" style={{ background: `var(--term-color-${color})` }} />
        ))}
      </div>
    </div>
  )
}
