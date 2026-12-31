import type { Pull } from "@veynode/protocol"
import { GitMergeIcon, GitPullRequestDraftIcon, GitPullRequestIcon } from "lucide-react"

/** Green while it is open, red when a check failed, purple once it is merged, as GitHub has them. */
export function pullWords({ number, state, checks }: Pull): string {
  const words = `#${number} · ${state === "open" ? "Open" : state === "draft" ? "Draft" : "Merged"}`
  if (!checks) return words
  if (checks.failed > 0) return `${words} · ${checks.failed} of ${checks.total} checks failed`
  return `${words} · ${checks.running > 0 ? "Checks running" : "Checks passed"}`
}

export function PullIcon({ pull, className = "size-3.5" }: { pull: Pull; className?: string }) {
  const Icon =
    pull.state === "merged" ? GitMergeIcon : pull.state === "draft" ? GitPullRequestDraftIcon : GitPullRequestIcon
  const colour = pull.checks?.failed
    ? "text-(--failed)"
    : pull.state === "merged"
      ? "text-[oklch(0.58_0.18_300)]"
      : pull.state === "draft"
        ? "text-muted-foreground"
        : "text-[oklch(0.6_0.15_150)]"
  return <Icon className={`flex-none ${colour} ${className}`} role="img" aria-label={pullWords(pull)} />
}
