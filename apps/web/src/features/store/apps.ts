import { isServerOfApp, type McpServerInfo, type StoreApp } from "@veynode/protocol"
import { hasWords } from "@veynode/ui"

import type { Place } from "../../data/nodes"

/** Veynode's own. It is in no list, so it is there without the network too. */
export const GIT: StoreApp & { npm: string } = {
  id: "git",
  name: "Git",
  by: "Veynode",
  what: "Changes, commits, branches and history beside a chat",
  website: "https://veynode.com",
  license: "AGPL-3.0-only",
  npm: "@veynode/git-mcp-app",
  args: [],
  hasPicture: false,
}

/** Its server on a computer. That of Git no agent has, and its computer says in another way how it is. */
export function serverOf(app: StoreApp, { view }: Place): McpServerInfo | undefined {
  if (app !== GIT) return view.servers.find(({ target }) => isServerOfApp(app, target))
  const { git } = view.ownApps
  const status = { coming: "connecting", ready: "ready", failed: "failed" } as const
  return view.config.git
    ? {
        name: app.name,
        target: GIT.npm,
        pairs: [],
        status: status[git.is],
        ...(git.is === "failed" && { error: git.error }),
      }
    : undefined
}

/** Whether that computer can have it. Of one that did not say what it runs nobody knows, so it may try. */
export const runsOn = ({ systems }: StoreApp, { view }: Place): boolean =>
  !systems || !view.system || systems.includes(view.system)

const SYSTEM = { mac: "a Mac", linux: "Linux", windows: "Windows" }

export const neededSystem = ({ systems = [] }: StoreApp): string => systems.map((one) => SYSTEM[one]).join(" or ")

export const wantsSignIn = ({ status, switchedOff }: McpServerInfo): boolean => status === "sign_in" && !switchedOff

/** How that is, in a word or two. */
export function stateOf({ status, switchedOff }: McpServerInfo) {
  if (switchedOff) return "Switched off"
  if (status === "sign_in") return "Not signed in"
  if (status === "failed") return "Not working"
  // The first time it may have to be downloaded.
  return status === "connecting" ? "Starting" : "Installed"
}

/** Those with all the words the person looks for, but none that no computer there can have. */
export const foundApps = (apps: StoreApp[], find: string, there: Place[]): StoreApp[] =>
  apps.filter(
    (app) =>
      hasWords(`${app.name} ${app.by} ${app.what}`, find) &&
      there.some((place) => runsOn(app, place) || serverOf(app, place)),
  )
