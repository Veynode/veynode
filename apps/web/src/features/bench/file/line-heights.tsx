import { CodeLine } from "@veynode/ui"
import { heightSample, type Readings } from "@veynode/virtual-list"

/** The widest letter. */
const SAMPLE = "W".repeat(20)

/** For a list of the lines of a file: one for each place where they look different. */
export const lineSamples = () => ({
  row: heightSample(<CodeLine no={1} text="0" />),
  text: {
    node: <CodeLine no={1} text={SAMPLE} />,
    read: (drawn: HTMLElement) => {
      const text = drawn.querySelector('[data-slot="code-text"]')!
      return {
        room: text.getBoundingClientRect().width,
        letter: text.firstElementChild!.getBoundingClientRect().width / SAMPLE.length,
      }
    },
  },
})

/** Letters of other scripts are not all as wide as these, and where a line breaks only the browser knows. */
export function lineHeight(
  { text }: { text: string },
  _width: number,
  by: Readings<ReturnType<typeof lineSamples>>,
): number | undefined {
  if (text.length * by.text.letter >= by.text.room || !/^[ -~\t]*$/.test(text)) return
  if (text.includes("\t") && text.replaceAll("\t", "    ").length * by.text.letter >= by.text.room) return
  return by.row
}
/** In px, until it is known. */
export const LINE = 20
