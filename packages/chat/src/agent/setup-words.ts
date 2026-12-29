import type { Setup, SetupStep } from "@veynode/protocol"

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
type SetupWayOn = { to: SetupWay; name: string; isMain?: boolean }

export type SetupWords = {
  title: string
  detail: string
  /** What it is about: the project, or the computer that lacks something. */
  about: "project" | "computer"
  failed: boolean
  /** Undefined: they say nothing that helps. */
  steps?: { kind: SetupStep; is: Setup["steps"][number]["is"]; name: string; says?: string; end?: string }[]
  ways: SetupWayOn[]
}

const homely = (path: string) => path.replace(/^(?:[a-z]:)?\/(Users|home)\/[^/]+/i, "~")
const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1)

const STOP: SetupWayOn = { to: "stop", name: "Stop" }
const AGAIN: SetupWayOn = { to: "again", name: "Try again" }

/** What the card says of a project that is on its way. `computer`: where it goes, in a sentence. */
export function setupInWords(setup: Setup, computer: string, agent: string): SetupWords {
  const { project, from, is, why, arrived, bytes } = setup
  const isHere = setup.steps[0]?.is === "done"
  const at = setup.to ?? computer
  /** It is for a chat that goes there after it, and can stay where it is. */
  const leave: SetupWayOn[] = setup.to === undefined ? [] : [{ to: "stop", name: "Stay here" }]
  const anyway: SetupWayOn[] = isHere ? [{ to: "anyway", name: "Start anyway" }] : []
  const steps = setup.steps.map(({ kind, is }) => {
    if (kind === "env") return { kind, is, name: "Bring .env along" }
    if (kind === "project") {
      const says = is !== "done" && arrived !== undefined && bytes ? partInWords(arrived, bytes) : undefined
      return { kind, is, name: `Get the project from ${from}`, ...(says && { says }) }
    }
    const says =
      is !== "failed" || why?.kind !== "install"
        ? undefined
        : why.missing
          ? `${why.missing} is not installed on ${at}`
          : why.said
    return {
      ...{ kind, is, name: "Install dependencies" },
      ...(says ? { says } : setup.command && { end: setup.command }),
    }
  })
  const project_ = { about: "project" as const, steps }
  const computer_ = { about: "computer" as const, failed: true }
  if (is === "going")
    return {
      ...project_,
      ...{ title: `Setting up ${project} on ${at}`, detail: homely(setup.folder), failed: false, ways: [STOP] },
    }
  if (is === "waiting")
    return {
      ...project_,
      title: `Waiting for ${from}`,
      detail: "It is offline. This goes on by itself once it is back",
      ...{ failed: false, ways: [STOP] },
    }
  if (is === "stopped")
    return {
      ...project_,
      title: `${project} is not set up yet`,
      detail: isHere ? `It is on ${at}, the rest was stopped` : "You stopped it. What has arrived is kept",
      ...{ failed: false, ways: [...anyway, ...leave, { to: "again", name: "Continue", isMain: true }] },
    }
  if (why?.kind === "install")
    return {
      ...project_,
      title: "Dependencies were not installed",
      detail: `${project} is on ${at}, the rest is done`,
      failed: true,
      ways: [...anyway, AGAIN, { to: "fix", name: `Ask ${agent} to fix it`, isMain: true }],
    }
  if (why?.kind === "git") {
    if (why.installing)
      return {
        ...{ about: "computer", failed: false },
        title: `Waiting for Git on ${at}`,
        detail: "macOS asks on its screen. This goes on by itself once Git is there",
        ways: [...leave, AGAIN],
      }
    return {
      ...computer_,
      title: `${capital(at)} has no Git yet`,
      detail: why.canInstall
        ? "Apple's command line tools have it. macOS asks on its screen"
        : "Install it there, and try again",
      ways: [...leave, why.canInstall ? { to: "git", name: `Install on ${at}`, isMain: true } : AGAIN],
    }
  }
  if (why?.kind === "room")
    return {
      ...computer_,
      title: `Not enough room on ${at}`,
      detail: `${project} needs ${bytesInWords(why.needs)}, ${bytesInWords(why.free)} are free`,
      ways: [...leave, AGAIN],
    }
  return {
    ...project_,
    title: `${project} could not be set up on ${at}`,
    detail: why?.kind === "other" ? why.words : "Something went wrong",
    ...{ failed: true, ways: [...anyway, ...leave, { ...AGAIN, isMain: true }] },
  }
}
