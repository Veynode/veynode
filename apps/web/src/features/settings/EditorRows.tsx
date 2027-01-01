import { useMutation, useQuery } from "@tanstack/react-query"
import { DEFAULT_EDITOR_THEME } from "@veynode/protocol"
import { Button, CodeLine, CodeThemed, tokensOf, useCopy, useHighlightedSides } from "@veynode/ui"
import { KNOWN_THEMES } from "@veynode/ui/code-themes"
import { CodeXmlIcon, FolderIcon } from "lucide-react"

import { useNode } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { homely } from "../../shell/homely"
import { ownThemesQuery, useEditorTheme } from "../../shell/editor-theme"
import { Choice } from "./Choice"
import { Row, Rows } from "./Rows"

/** How often it looks whether a theme that is being written has changed, while the preview is there. */
const LOOK_MS = 2000

const useThemes = () => useQuery({ ...ownThemesQuery, refetchInterval: LOOK_MS }).data
/** What they are called. */
export const useOwnThemes = () => useThemes()?.themes.map(({ name }) => name) ?? []

/** Where the person puts their own, for files and terminals. */
export function OwnThemesRow() {
  const folder = useThemes()?.folder
  const [copied, copy] = useCopy()
  return (
    folder && (
      <Row icon={<FolderIcon />} name="Your VS Code themes" detail={<span title={folder}>In {homely(folder)}</span>}>
        <Button size="sm" variant="outline" onClick={() => void copy(folder)}>
          {copied ? "Copied" : "Copy path"}
        </Button>
      </Row>
    )
  )
}

/** How files look, on every device: known themes, and those the person has put beside this computer's `config.json`. */
export function EditorRows() {
  const { theme } = useNode().config.editor
  const { mutate } = useMutation(nodeMutation("config/set"))
  const { problem } = useEditorTheme()
  const own = useOwnThemes()
  return (
    <div className="flex flex-col gap-2">
      <Rows>
        <Row
          icon={<CodeXmlIcon />}
          name="Editor theme"
          problem={problem !== undefined && "Cannot be used"}
          reason={problem}
        >
          <Choice
            label="Editor theme"
            value={theme}
            options={[DEFAULT_EDITOR_THEME, ...own, ...KNOWN_THEMES]}
            onChoose={(theme) => mutate({ editor: { theme } })}
          />
        </Row>
        <OwnThemesRow />
      </Rows>
      <Preview />
    </div>
  )
}

/** The fast inverse square root of Quake III Arena (id Software, 1999), nearly as it stands there. */
const SAMPLE = `#include "q_shared.h"

float Q_rsqrt( float number ) {
  const float threehalfs = 1.5F;
  float x2 = number * 0.5F, y = number;

  // evil floating point bit level hacking
  long i = * ( long * ) &y;
  i = 0x5f3759df - ( i >> 1 );  // what the...?
  y = * ( float * ) &i;
  y = y * ( threehalfs - ( x2 * y * y ) );
  return y;
}`

/** White in the light, also on a phone, where the page is grey: it is a card like those around it. */
function Preview() {
  const { theme } = useEditorTheme()
  return (
    <CodeThemed
      theme={theme}
      role="img"
      aria-label="Preview of the editor theme"
      className="overflow-hidden rounded-xl border bg-background py-2 not-dark:[--background:#fff]"
    >
      <Sample />
    </CodeThemed>
  )
}

function Sample() {
  const coloured = useHighlightedSides("q_math.c", undefined, SAMPLE)?.new
  return SAMPLE.split("\n").map((line, i) => (
    <CodeLine key={i} no={i + 1} text={line} tokens={coloured && tokensOf(coloured, i)} />
  ))
}
