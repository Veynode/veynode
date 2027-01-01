import type { Setup, SetupStep } from "@veynode/protocol"

import { spent } from "../parts/Elapsed"

const UNITS = ["B", "KB", "MB", "GB", "TB"]

/** Which unit so much is said in, and how much of that it is. */
function scaled(bytes: number): [unit: number, amount: number] {
  let unit = 0
  let amount = bytes
  // Not "1000 KB".
  while (Math.round(amount) >= 1000 && unit < UNITS.length - 1) {
    amount /= 1000
    unit++
  }
  return [unit, amount]
}

const digits = (unit: number, amount: number) => (unit < 2 || amount >= 9.95 ? 0 : 1)

/** "84 MB", "2.1 GB": how large something is, as people say it. */
export function bytesInWords(bytes: number): string {
  const [unit, amount] = scaled(bytes)
  return `${amount.toFixed(digits(unit, amount))} ${UNITS[unit]}`
}

/** "52 of 84 MB", in the unit of the whole. */
export function partInWords(arrived: number, bytes: number): string {
  const [unit, amount] = scaled(bytes)
  const so = Math.min(arrived, bytes) / 1000 ** unit
  return `${so.toFixed(digits(unit, amount))} of ${bytesInWords(bytes)}`
}

/** What can be done about it, as `session/setup` takes it. */
export type SetupWay = "again" | "anyway" | "fix" | "stop" | "git"
type SetupWayOn = { to: SetupWay; name: string }

export type SetupWords = {
  title: string
  /** One line, whatever happens: what is done now, or what is wrong. */
  detail: string
  /** What it is about: the project, or the computer that lacks something. */
  about: "project" | "computer"
  failed: boolean
  steps: { kind: SetupStep; is: Setup["steps"][number]["is"]; name: string; end?: string | undefined }[]
  /** The one on the card. `isMain`: it leads on, and does not only stop it. */
  way?: SetupWayOn & { isMain?: boolean }
  /** What else can be done. */
  more: SetupWayOn[]
  /** All of what went wrong, as it was said. */
  error?: string | undefined
  /** What else there is to know. */
  note?: string | undefined
}

const homely = (path: string) => path.replace(/^(?:[a-z]:)?\/(Users|home)\/[^/]+/i, "~")
const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1)

const STOP: SetupWayOn = { to: "stop", name: "Stop" }
const AGAIN: SetupWayOn = { to: "again", name: "Try again" }
const NOW: Record<SetupStep, string> = {
  project: "Getting the project",
  env: "Bringing .env along",
  install: "Installing dependencies",
}

/** What the card says of a project that is on its way, and once it is there. `computer`: where it goes, in a sentence. */
export function setupInWords(setup: Setup, computer: string, agent: string): SetupWords {
  const { project, from, is, why, arrived, bytes } = setup
  const isHere = setup.steps[0]?.is === "done"
  const at = setup.to ?? computer
  /** It is for a chat that goes there after it, and can stay where it is. */
  const leave: SetupWayOn[] = setup.to === undefined ? [] : [{ to: "stop", name: "Stay here" }]
  const anyway: SetupWayOn[] = isHere ? [{ to: "anyway", name: "Start anyway" }] : []
  const size = bytes === undefined ? undefined : bytesInWords(bytes)
  const part = !isHere && arrived !== undefined && bytes ? partInWords(arrived, bytes) : undefined
  const steps = setup.steps.map(({ kind, is }) => ({
    ...{ kind, is },
    ...(kind === "project"
      ? { name: `Get the project from ${from}`, end: part ?? size }
      : kind === "env"
        ? { name: "Bring .env along" }
        : { name: "Install dependencies", end: setup.command }),
  }))
  const project_ = { about: "project" as const, failed: false, steps, more: [] }
  // Nothing of the project went wrong: it did not begin.
  const computer_ = {
    about: "computer" as const,
    failed: true,
    steps: steps.map((step) => (step.is === "failed" ? { ...step, is: "next" as const } : step)),
    more: leave,
  }
  if (is === "done") return { ...project_, title: `${project} is ready on ${at}`, ...doneInWords(setup, size) }
  if (is === "going") {
    const now = (setup.steps.find(({ is }) => is === "going") ?? setup.steps.find(({ is }) => is === "next"))?.kind
    const doing = now && NOW[now]
    return {
      ...project_,
      title: `Setting up ${project} on ${at}`,
      detail: [doing ?? homely(setup.folder), now === "project" && part].filter(Boolean).join(" · "),
      way: STOP,
      note: `It goes to ${homely(setup.folder)}.`,
    }
  }
  if (is === "waiting")
    return {
      ...project_,
      title: `Waiting for ${from}`,
      detail: part ? `Offline · ${part}` : "Offline",
      way: STOP,
      note: "This goes on by itself once it is back.",
    }
  if (is === "stopped")
    return {
      ...project_,
      title: `${project} is not set up yet`,
      detail: isHere ? "The rest was stopped" : "Stopped, what arrived is kept",
      way: { to: "again", name: "Continue", isMain: true },
      more: [...anyway, ...leave],
    }
  if (why?.kind === "install")
    return {
      ...project_,
      title: "Dependencies were not installed",
      detail: `The rest is on ${at}`,
      failed: true,
      way: { to: "fix", name: `Ask ${agent} to fix it`, isMain: true },
      more: [AGAIN, ...anyway],
      error: why.missing ? `${why.missing} is not installed on ${at}` : why.said,
    }
  if (why?.kind === "git") {
    if (why.installing)
      return {
        ...{ ...computer_, failed: false },
        title: `Waiting for Git on ${at}`,
        detail: "macOS asks on its screen",
        way: { ...AGAIN, isMain: true },
        note: "This goes on by itself once Git is there.",
      }
    return {
      ...computer_,
      title: `${capital(at)} has no Git yet`,
      detail: why.canInstall ? "macOS asks on its screen" : "Install it there, and try again",
      way: why.canInstall ? { to: "git", name: "Install Git", isMain: true } : { ...AGAIN, isMain: true },
      ...(why.canInstall && { note: "Apple's command line tools have it." }),
    }
  }
  if (why?.kind === "room")
    return {
      ...computer_,
      title: `Not enough room on ${at}`,
      detail: `${project} needs ${bytesInWords(why.needs)}, ${bytesInWords(why.free)} are free`,
      way: { ...AGAIN, isMain: true },
    }
  const words = why?.kind === "other" ? why.words : undefined
  return {
    ...project_,
    title: `${project} could not be set up on ${at}`,
    detail: words ?? "Something went wrong",
    failed: true,
    way: { ...AGAIN, isMain: true },
    more: [...anyway, ...leave],
    error: words,
  }
}

/** What the talk keeps of it. */
function doneInWords(
  { from, startedAt, endedAt, left = [], steps }: Setup,
  size: string | undefined,
): Pick<SetupWords, "detail" | "note"> {
  const facts = [
    `From ${from}`,
    size,
    endedAt !== undefined && spent(Math.max(1, Math.round((endedAt - startedAt) / 1000))),
    steps.some(({ kind, is }) => kind === "install" && is === "skipped") && "without dependencies",
  ]
    .filter(Boolean)
    .join(" · ")
  if (left.length === 0) return { detail: facts }
  return {
    detail: `${left.length === 1 ? left[0] : `${left.length} things`} did not come along`,
    note: `${facts}. Did not come along: ${left.join(", ")}`,
  }
}
