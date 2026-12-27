import { Progress, Spinner } from "@veynode/ui"

import { isUnderWay, type Step } from "./updating"

/** At the end of a computer's row, while its update is under way. */
export function UpdateMark({ step }: { step: Step | undefined }) {
  if (step?.is === "coming")
    return (
      <Progress
        aria-label="Downloading"
        value={Math.round(step.share * 100)}
        // The usual ground of it is that of the card.
        className="w-20 *:data-[slot=progress-track]:h-1.5 *:data-[slot=progress-track]:bg-foreground/10"
      />
    )
  return isUnderWay(step) && <Spinner className="size-4 text-muted-foreground" />
}
