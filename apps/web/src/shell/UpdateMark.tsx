import { Progress, Spinner } from "@veynode/ui"

import { isUnderWay, type Step } from "./update-state"

/** At the end of a computer's row, while its update is under way. */
export function UpdateMark({ step }: { step: Step | undefined }) {
  if (step?.is === "coming")
    return <Progress aria-label="Downloading" value={Math.round(step.share * 100)} className="w-20" />
  return isUnderWay(step) && <Spinner className="size-4 text-muted-foreground" />
}
