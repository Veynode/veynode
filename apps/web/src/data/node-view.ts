import {
  type Agent,
  type Computer,
  type ComputerForm,
  type MacModel,
  type ComputerUse,
  type Config,
  defaultConfig,
  type DesktopSystem,
  type DiskCopy,
  type FolderIcons,
  type GlobalTabs,
  type Localhost,
  type McpServerInfo,
  type MoveSent,
  type OnlyControlled,
  type Running,
  type ScheduledTask,
  type Session,
  type SignInPage,
  type Update,
  type WebEngines,
  type OwnApp,
  type OwnAppState,
} from "@veynode/protocol"

import type { LinkStatus, NodeEvent } from "./link"

/**
 * How far a connection is that went. `lapse`: a moment ago, and most are back before anybody has to hear of it.
 * `reconnecting`: it takes longer. `away`: so long that it may not come back by itself soon. `off`: its computer is known
 * not to be there. `there`: none went, also while the first one is still made.
 */
export type Reach = "there" | "lapse" | "reconnecting" | "away" | "off"

/** What the node says of itself, for the lists. */
export type NodeView = {
  status: LinkStatus
  reach: Reach
  /** The version it speaks. 0 until it said so. */
  protocol: number
  /** It was there, and its last hello was in a version that this page speaks with. It stays so while it is away. */
  understood: boolean
  agents: Agent[]
  /** Those whose chats are still there. */
  removedAgents: Agent[]
  /** By agent: the page on which the person signs in to it, while they do. */
  signInPages: Record<string, SignInPage>
  /** The newest first, without `sides`. */
  sessions: Session[]
  /** Those that are in no list: the side chats, and the runs of scheduled tasks. */
  sides: Session[]
  folderIcons: FolderIcons
  servers: McpServerInfo[]
  /** How it is with those of Veynode's own Apps that `config` has. */
  ownApps: Record<OwnApp, OwnAppState>
  config: Config
  /** The session whose agent uses that computer's apps now. */
  computerUse: ComputerUse | null
  /** What the system of its computer calls it. Empty until it said so. For a person it is the name of its `Place`. */
  name: string
  /** Its id in the account. Undefined without one, until it said so, and from one before 129. */
  device: string | undefined
  /** Undefined until it said so, and from one before 0.2.0-beta.22. */
  system: DesktopSystem | undefined
  form: ComputerForm | undefined
  /** Specific Mac hardware model, when detected. Undefined from one before 144. */
  macModel: MacModel | undefined
  /** Irreversible local hash of this computer's stable machine ID. Undefined from one before 144. */
  machineHash: string | undefined
  /** Undefined until it said so. */
  hasDesktop: boolean | undefined
  /** Not where the system has nothing for it, nor where Veynode is too old to have the setting. */
  canPreventSleep: boolean
  /** Whether files can be dragged out of this page to the apps there: only on that computer itself. */
  dragsOut: boolean
  /** The others of the person's account, told only to its own pages. */
  computers: Computer[]
  /** The id that those know it by. */
  here: string | undefined
  /** What of others is at its `localhost` now. Told only to who may sit at it, and by none before 127. */
  localhosts: Localhost[]
  /** That computer is only controlled. Told only to its own pages. */
  controlled: OnlyControlled | undefined
  /** What can show web pages there. Undefined until it said so. */
  webEngines: WebEngines | undefined
  /** Its version, and a newer one. Undefined: it cannot update itself, as in development and before 0.2.0-beta.12. */
  update: Update | undefined
  /** What agents do there at set times. Undefined until it said so. */
  scheduled: ScheduledTask[] | undefined
  /** The files that are on their way to it, and for a moment those that have come. */
  copies: DiskCopy[]
  /** The chats that are on their way from there. */
  moves: MoveSent[]
  /** Undefined until it said so. */
  global: GlobalTabs | undefined
  /** What runs beside its chats, some of which may be gone or have nothing any more: see shell/running.ts. Undefined until it said so, and from one before 79. */
  running: Running[] | undefined
}

/** One from before 104 has them in itself. */
const builtIn: NodeView["ownApps"] = { git: { is: "ready" } }

export const nothingYet: NodeView = {
  status: "connecting",
  reach: "there",
  protocol: 0,
  understood: false,
  agents: [],
  removedAgents: [],
  signInPages: {},
  sessions: [],
  sides: [],
  folderIcons: {},
  servers: [],
  ownApps: builtIn,
  config: defaultConfig,
  computerUse: null,
  name: "",
  device: undefined,
  system: undefined,
  form: undefined,
  macModel: undefined,
  machineHash: undefined,
  hasDesktop: undefined,
  canPreventSleep: false,
  dragsOut: false,
  computers: [],
  here: undefined,
  localhosts: [],
  controlled: undefined,
  webEngines: undefined,
  update: undefined,
  scheduled: undefined,
  copies: [],
  moves: [],
  global: undefined,
  running: undefined,
}
/** What a browser keeps of its own may be from an older version, without every setting. Then the usual one holds. */
const wholeConfig = (config: Config): Config => ({
  ...defaultConfig,
  ...config,
  web: { ...defaultConfig.web, ...config.web },
})

const isListed = ({ parentSessionId, run }: Session) => parentSessionId === undefined && !run
const inLists = (all: Session[]) => ({
  sessions: all.filter(isListed).toSorted((a, b) => b.createdAt - a.createdAt),
  sides: all.filter((session) => !isListed(session)),
})

/** What an event of a node that this page understands changes in its view. Undefined: nothing. */
export function told(known: NodeView, event: NodeEvent): Partial<NodeView> | undefined {
  switch (event.event) {
    case "hello":
      return {
        status: "online",
        reach: "there",
        protocol: event.protocol,
        understood: true,
        agents: event.agents,
        removedAgents: event.removedAgents,
        ...inLists(event.sessions),
        folderIcons: event.folderIcons,
        servers: event.servers,
        ownApps: event.ownApps ?? builtIn,
        config: wholeConfig(event.config),
        computerUse: event.computerUse,
        name: event.name,
        device: event.device,
        system: event.system,
        form: event.form,
        macModel: event.macModel,
        machineHash: event.machineHash,
        hasDesktop: event.hasDesktop,
        canPreventSleep: event.canPreventSleep ?? false,
        dragsOut: event.dragsOut ?? false,
        computers: event.computers,
        here: event.here,
        localhosts: event.localhosts ?? [],
        controlled: event.controlled,
        webEngines: event.webEngines,
        update: event.update,
        scheduled: event.scheduled,
        copies: event.copies ?? [],
        // It tells of them again in a moment.
        moves: [],
        global: event.global,
        running: event.running,
      }
    case "session": {
      const { session } = event
      const { sessions, sides } = known
      return inLists([session, ...[...sessions, ...sides].filter(({ id }) => id !== session.id)])
    }
    case "session_removed":
      return inLists([...known.sessions, ...known.sides].filter(({ id }) => id !== event.sessionId))
    case "running": {
      const { running } = event
      return { running: [...(known.running ?? []).filter((one) => one.sessionId !== running.sessionId), running] }
    }
    case "agents":
      return { agents: event.agents, removedAgents: event.removedAgents }
    case "agent_sign_in":
      return { signInPages: { ...known.signInPages, [event.agent]: event } }
    case "servers":
      return { servers: event.servers }
    case "own_apps":
      return { ownApps: event.ownApps }
    case "global":
      return known.global && { global: { ...known.global, bench: event.bench } }
    case "web_engines":
      return { webEngines: event.webEngines }
    case "update":
      return { update: event.update }
    case "scheduled":
      return { scheduled: event.scheduled }
    case "copies":
      return { copies: event.copies }
    case "moves":
      return { moves: event.moves }
    case "config":
      return { config: wholeConfig(event.config) }
    case "computers":
      return { computers: event.computers, here: event.here, controlled: event.controlled }
    case "localhosts":
      return { localhosts: event.localhosts }
    case "computer_use":
      return { computerUse: event.using }
    case "folder_icons":
      return { folderIcons: event.folderIcons }
    default:
      return undefined
  }
}
