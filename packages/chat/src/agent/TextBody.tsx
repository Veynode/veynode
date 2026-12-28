import { CodeBlock, Terminal } from "@veynode/ui"

import type { SentText } from "./timeline"

/** The words of what goes with a message, for a person to read. */
export function TextBody({ name, as, text }: Pick<SentText, "as" | "text"> & { name: string }) {
  if (as === "terminal") return <Terminal output={text} />
  return (
    <CodeBlock code={text} language={as === "html" ? "html" : "txt"} label={`What the agent was told of ${name}`} />
  )
}
