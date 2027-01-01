import {
  type ChosenIcon,
  type ComputerForm,
  type Config,
  defaultConfig,
  type DesktopSystem,
  type FolderIcons,
  type MacModel,
  type Session,
} from "@veynode/protocol"

import { KEPT_AS } from "./hosted"

/** What the lists show of a computer and its chats. */
export type KeptChats = {
  sessions: Session[]
  folderIcons: FolderIcons
  /** Only the icon and the name in it are kept. */
  config: Config
  hasDesktop: boolean | undefined
  system: DesktopSystem | undefined
  form: ComputerForm | undefined
  macModel: MacModel | undefined
  machineHash: string | undefined
}

/** Where those of a computer are in `localStorage`, by its id. */
const PREFIX = `${KEPT_AS}chats-`

const rowOf = ({
  id,
  agent,
  onlyTabs,
  cwd,
  noFolder,
  title,
  icon,
  createdAt,
  endedAt,
  askedAt,
  archivedAt,
  pinnedAt,
  startedBy,
}: Session) => ({
  id,
  agent,
  onlyTabs,
  cwd,
  noFolder,
  title,
  icon,
  createdAt,
  endedAt,
  askedAt,
  archivedAt,
  pinnedAt,
  startedBy,
})

// A status update normally replaces just one session, and none of what is kept about it.
const encoded = new WeakMap<KeptChats, string>()
function sameListing(now: KeptChats, last: KeptChats) {
  let changed = false
  return (
    now.folderIcons === last.folderIcons &&
    now.config.icon === last.config.icon &&
    now.config.name === last.config.name &&
    now.hasDesktop === last.hasDesktop &&
    now.system === last.system &&
    now.form === last.form &&
    now.macModel === last.macModel &&
    now.machineHash === last.machineHash &&
    now.sessions.length === last.sessions.length &&
    now.sessions.every((one, i) => {
      const was = last.sessions[i]!
      if (one === was) return true
      // A fresh list from the node is cheaper to encode once than to compare row by row.
      if (changed || one.id !== was.id) return false
      changed = true
      return JSON.stringify(rowOf(one)) === JSON.stringify(rowOf(was))
    })
  )
}

function listingOf({
  sessions,
  folderIcons,
  config: { icon, name },
  hasDesktop,
  system,
  form,
  macModel,
  machineHash,
}: KeptChats) {
  return JSON.stringify({
    sessions: sessions.map(rowOf),
    folderIcons,
    icon,
    name,
    hasDesktop,
    system,
    form,
    macModel,
    machineHash,
  })
}

/**
 * The chats of the other computers as each said them last, in this browser: so they are in the list of a page that is
 * loaded while their computer is away. Storage may be off or full. Then they are not.
 */
export const keptChats = {
  of(computerId: string): KeptChats {
    try {
      return read(JSON.parse(localStorage.getItem(PREFIX + computerId) ?? "null"))
    } catch {
      return read(null)
    }
  },

  /** What a chat does is left out: nobody knows that while its computer is away. */
  keep(computerId: string, now: KeptChats, last: KeptChats): void {
    try {
      const prior = encoded.get(last)
      const text = prior && sameListing(now, last) ? prior : listingOf(now)
      // Another tab may have cleared or replaced the entry since our last write.
      localStorage.setItem(PREFIX + computerId, text)
      encoded.delete(last)
      encoded.set(now, text)
    } catch {
      // As it was before.
    }
  },

  /** Forgets those of every other computer. */
  only(computerIds: string[]): void {
    try {
      const wanted = new Set(computerIds.map((id) => PREFIX + id))
      for (const key of Object.keys(localStorage))
        if (key.startsWith(PREFIX) && !wanted.has(key)) localStorage.removeItem(key)
    } catch {
      // There are none.
    }
  },
}

const SYSTEMS: DesktopSystem[] = ["mac", "linux", "windows"]
const FORMS: ComputerForm[] = ["laptop", "desktop", "mini", "server", "cloud"]
const MAC_MODELS: MacModel[] = ["macbook-pro", "macbook-air", "mac-mini", "mac-studio"]

/** It may be anything, such as what another version of Veynode has written. */
function read(saved: unknown): KeptChats {
  const { sessions, folderIcons, icon, name, hasDesktop, system, form, macModel, machineHash } = (saved ??
    {}) as Record<string, unknown>
  return {
    sessions: (Array.isArray(sessions) ? (sessions as unknown[]) : []).flatMap((one): Session[] => {
      const row = (one ?? {}) as Session
      const isRow = [row.id, row.cwd, row.title].every((text) => typeof text === "string")
      return isRow && typeof row.createdAt === "number" ? [{ ...row, status: "idle", updatedAt: row.createdAt }] : []
    }),
    folderIcons: folderIcons && typeof folderIcons === "object" ? (folderIcons as FolderIcons) : {},
    config: {
      ...defaultConfig,
      ...(icon && typeof icon === "object" ? { icon: icon as ChosenIcon } : {}),
      ...(typeof name === "string" && { name }),
    },
    hasDesktop: typeof hasDesktop === "boolean" ? hasDesktop : undefined,
    system: SYSTEMS.find((one) => one === system),
    form: FORMS.find((one) => one === form),
    macModel: MAC_MODELS.find((one) => one === macModel),
    machineHash: typeof machineHash === "string" && machineHash ? machineHash : undefined,
  }
}
