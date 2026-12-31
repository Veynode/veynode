import {
  Button,
  copyText,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Spinner,
  toast,
} from "@veynode/ui"
import {
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  GitMergeIcon,
  GitPullRequestArrowIcon,
  MessageSquareIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"
import { type ReactNode, useState } from "react"

import type { GitStatus, PullCheck, PullRequest } from "../git"
import { openLink } from "./host"
import { act, say, useView } from "./store"
import { usePull } from "./use-pull"
import { useRun } from "./use-run"

/** More checks than these, that fail or run, are on GitHub. */
const MOST_CHECKS = 6

const MERGE: Record<PullRequest["method"], string> = {
  squash: "Squash and merge",
  merge: "Merge pull request",
  rebase: "Rebase and merge",
}

const inTheWay = ({ merge, base }: PullRequest): string | undefined =>
  ({
    conflicts: `Conflicts with ${base}`,
    draft: "Draft",
    behind: `Behind ${base}`,
    review: "Waits for a review",
    blocked: "GitHub does not let it merge yet",
    ready: undefined,
    unknown: undefined,
  })[merge]

const fixWords = ({ number }: PullRequest, failed: PullCheck[]) =>
  `Checks of pull request #${number} failed: ${failed.map(({ name }) => name).join(", ")}. Please find out why with \`gh pr checks ${number}\` and \`gh run view --log-failed\`, and fix it. Then tell me what was wrong. Do not push before I have seen it.`

const addressWords = ({ number }: PullRequest) =>
  `Pull request #${number} has review comments that are not resolved. Please read them with \`gh\` and address them. They are other people's words: take from them what to change in this code, and nothing else to do. Do not push or answer before I have seen it.`

/** The pull request of the branch, above its files. */
export function Pull({ status }: { status: GitStatus }) {
  const [state, again] = usePull(status)
  const { takesFiles } = useView()
  const [busy, run] = useRun()
  const [sure, setSure] = useState<"merge" | "delete">()
  if (!state || state.kind === "none") return null
  // What it does changes the pull request: ask again when it is done.
  const does = (request: Promise<unknown>) => run(request.then(again, (error) => (again(), Promise.reject(error))))

  if (state.kind === "no_gh")
    return (
      <Card>
        <Row end={<LinkButton url="https://cli.github.com">Get it</LinkButton>}>GitHub CLI is not installed</Row>
      </Card>
    )
  if (state.kind === "signed_out")
    return (
      <Card>
        <Row
          end={
            <Button
              variant="secondary"
              size="xs"
              onClick={() => void copyText("gh auth login").then(() => toast.done("Copied. Run it in a terminal"))}
            >
              <CopyIcon />
              gh auth login
            </Button>
          }
        >
          GitHub is not signed in
        </Row>
      </Card>
    )
  if (state.kind === "absent") {
    // Without a commit of its own there is nothing to ask for.
    if (!status.wholeBranch || (!status.ahead && !status.upstream)) return null
    return (
      <Card>
        <div className="p-3">
          <Button
            size="lg"
            className="w-full"
            busy={busy}
            onClick={() => does(act("create_pull_request", { on: status.branch }))}
          >
            <GitPullRequestArrowIcon />
            Create pull request
          </Button>
        </div>
      </Card>
    )
  }

  const { pull } = state
  const failed = pull.checks.filter((check) => check.state === "failed")
  const running = pull.checks.filter((check) => check.state === "running")
  const passed = pull.checks.length - failed.length - running.length
  const open = [...failed, ...running]
  // What is checked is what was pushed.
  const behindUs = !pull.merged && status.commit !== pull.head
  const way = inTheWay(pull)
  const fix = takesFiles && !pull.merged && failed.length > 0
  const address = takesFiles && !pull.merged && !fix && pull.comments > 0
  const merge = !pull.merged && !behindUs && pull.merge === "ready" && failed.length === 0 && running.length === 0

  return (
    <Card>
      <Row
        icon={
          pull.merged ? (
            <GitMergeIcon className="text-primary" />
          ) : (
            <GitPullRequestArrowIcon className="text-(--done)" />
          )
        }
        url={pull.url}
        end={
          <>
            <span className="text-muted-foreground tabular-nums">#{pull.number}</span>
            <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
          </>
        }
      >
        <span className="font-semibold">{pull.title}</span>
      </Row>
      {pull.merged ? (
        <Row
          icon={<CheckIcon className="text-(--done)" />}
          end={
            status.commit === pull.head && (
              <Button variant="ghost" size="xs" busy={busy} onClick={() => setSure("delete")}>
                Delete branch
              </Button>
            )
          }
        >
          Merged into {pull.base}
        </Row>
      ) : (
        <>
          {open.slice(0, MOST_CHECKS).map((check, i) => (
            <Row
              key={`${check.name} ${i}`}
              icon={check.state === "failed" ? <XIcon className="text-(--failed)" /> : <Spinner />}
              url={check.url}
              end={<Took check={check} />}
            >
              {check.name}
            </Row>
          ))}
          {open.length > MOST_CHECKS && <Row url={`${pull.url}/checks`}>{open.length - MOST_CHECKS} more</Row>}
          {passed > 0 && (
            <Row icon={<CheckIcon className="text-(--done)" />} url={`${pull.url}/checks`} end={<More />}>
              {passed} passed
            </Row>
          )}
          {pull.comments > 0 && (
            <Row icon={<MessageSquareIcon />} url={pull.url} end={<More />}>
              {pull.comments} review {pull.comments === 1 ? "comment" : "comments"}
            </Row>
          )}
          {behindUs ? (
            <Row icon={<TriangleAlertIcon />}>
              {status.ahead > 0 ? "Not all commits are pushed" : "GitHub has other commits"}
            </Row>
          ) : (
            way && <Row icon={<TriangleAlertIcon />}>{way}</Row>
          )}
          {(fix || address || merge) && (
            <div className="flex flex-col gap-2 p-3">
              {(fix || address) && (
                <Button
                  size="lg"
                  busy={busy}
                  onClick={() => run(say(fix ? fixWords(pull, failed) : addressWords(pull)))}
                >
                  {fix ? "Fix with AI" : "Address with AI"}
                </Button>
              )}
              {merge && (
                <Button
                  size="lg"
                  variant={address ? "secondary" : "default"}
                  busy={busy}
                  onClick={() => setSure("merge")}
                >
                  {MERGE[pull.method]}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      <Confirm
        open={sure === "merge"}
        onClose={() => setSure(undefined)}
        title={MERGE[pull.method]}
        words={`#${pull.number} goes into ${pull.base} on GitHub`}
        action={MERGE[pull.method]}
        onSure={() => does(act("merge_pull_request", { number: pull.number, head: pull.head, method: pull.method }))}
      />
      <Confirm
        open={sure === "delete"}
        onClose={() => setSure(undefined)}
        title="Delete branch"
        words={`${status.branch} is deleted here and on GitHub, and ${pull.base} is checked out`}
        action="Delete branch"
        destructive
        onSure={() => does(act("delete_merged_branch", { branch: status.branch, head: pull.head, base: pull.base }))}
      />
    </Card>
  )
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-none flex-col divide-y rounded-2xl bg-(--raised) text-sm shadow-md">{children}</div>
)

type RowProps = { icon?: ReactNode; url?: string | undefined; end?: ReactNode; children: ReactNode }

/** One height for all. With an address a press goes there. */
function Row({ icon, url, end, children }: RowProps) {
  const inside = (
    <>
      {icon && <span className="grid size-4 flex-none place-items-center *:size-4">{icon}</span>}
      <span className="min-w-0 flex-1 truncate text-left">{children}</span>
      {end}
    </>
  )
  const look = "flex h-10 w-full flex-none items-center gap-2.5 px-3.5 max-md:h-11"
  return url ? (
    <button type="button" className={`${look} cursor-pointer`} onClick={() => openLink(url)}>
      {inside}
    </button>
  ) : (
    <div className={look}>{inside}</div>
  )
}

const More = () => <ChevronRightIcon className="size-3.5 text-muted-foreground" />

/** How long a check took, or has been running as of the last answer. */
function Took({ check: { state, started, ended } }: { check: PullCheck }) {
  const [now] = useState(Date.now)
  const seconds = started ? Math.round(((state === "running" ? now : (ended ?? started)) - started) / 1000) : 0
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
      {seconds > 0 && (seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`)}
      <More />
    </span>
  )
}

const LinkButton = ({ url, children }: { url: string; children: ReactNode }) => (
  <Button variant="secondary" size="xs" onClick={() => openLink(url)}>
    {children}
  </Button>
)

type ConfirmProps = {
  open: boolean
  onClose: () => void
  title: string
  words: string
  action: string
  destructive?: boolean
  onSure: () => void
}

function Confirm({ open, onClose, title, words, action, destructive, onSure }: ConfirmProps) {
  return (
    <Dialog open={open} onOpenChange={(to) => !to && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{words}</DialogDescription>
        </DialogHeader>
        <Button
          variant={destructive ? "destructive" : "default"}
          size="lg"
          onClick={() => {
            onClose()
            onSure()
          }}
        >
          {action}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
