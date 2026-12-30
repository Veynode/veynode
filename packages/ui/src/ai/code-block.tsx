import { cn } from "cn"

import { type Token, tokensOf, useHighlightedSides } from "../diff/highlight"
import { Stretch, stretchesOf } from "../lib/stretch"
import { CommandWords } from "./command-words"
import { CopyPanel } from "./copy-panel"

export type CodeBlockProps = {
  code: string
  /** Its language, as a file extension: "sh", "ts". */
  language: string
  /** What it is, for a screen reader. */
  label: string
  /** Shows that over it, with the button to copy. */
  named?: boolean | undefined
  className?: string | undefined
}

/** Code to read whole and to copy: long lines wrap. Plain until its colours have loaded. */
export function CodeBlock({ code, language, label, named = false, className }: CodeBlockProps) {
  const coloured = useHighlightedSides(`.${language}`, undefined, code)?.new
  const lines = code.split("\n")
  const draw = (from: number, to: number) => {
    const text = lines.slice(from, to).join("\n")
    const tokens =
      coloured &&
      Array.from({ length: to - from }, (_, i): Token[] => tokensOf(coloured, from + i) ?? []).flatMap(
        (line, i): Token[] => (i > 0 ? [{ content: "\n" }, ...line] : line),
      )
    // Tokens that do not spell the code are of what it was before.
    const fits = tokens?.map((token) => token.content).join("") === text
    return language === "sh" ? (
      <CommandWords command={text} tokens={fits ? tokens : undefined} />
    ) : tokens && fits ? (
      tokens.map((token, i) => (
        <span key={i} style={{ color: token.color }}>
          {token.content}
        </span>
      ))
    ) : (
      text
    )
  }
  const stretches = stretchesOf(0, lines.length)
  return (
    <CopyPanel
      slot="code-block"
      heading={named ? label : undefined}
      content={code}
      className={cn("relative", className)}
    >
      <pre role="group" aria-label={label}>
        {stretches.length < 3
          ? draw(0, lines.length)
          : stretches.map(([from, to]) => (
              <Stretch key={from} first={from === 0} text={lines.slice(from, to)}>
                {() => (
                  <>
                    {draw(from, to)}
                    {"\n"}
                  </>
                )}
              </Stretch>
            ))}
      </pre>
    </CopyPanel>
  )
}
