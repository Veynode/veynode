import type { ChosenIcon } from "./requests";
import { AUTO_ENGINE, type WebConfig } from "./web";

/** Those a terminal has besides the ones for files. `Default` is light or dark as the page is, the others always. */
export const TERMINAL_THEMES = ["Default", "Light", "Dark"] as const;

export type TerminalConfig = {
  /** One of `TERMINAL_THEMES`, or as in `EditorConfig`. Before `EDITORS_SINCE` only the former. */
  theme: string;
  /** As it is called on the device that shows the terminal. */
  fontFamily: string;
  fontSize: number;
};

/** `Default` is light or dark as the page is. The others are the page's to know, or are files of the person's own. */
export const DEFAULT_EDITOR_THEME = "Default";
/** `theme`: may be one that is not there, or not any more. Then it is the usual one. */
export type EditorConfig = { theme: string };

/** How the page itself looks, in one browser. The first is the usual one. Their colours are the page's to know. */
export const THEMES = ["system", "light", "dark"] as const;
export const ACCENTS = ["blue", "teal", "green", "yellow", "orange", "pink", "purple"] as const;
export type Appearance = {
  theme?: (typeof THEMES)[number] | undefined;
  color?: (typeof ACCENTS)[number] | undefined;
};

/**
 * While what a computer does not fall asleep by itself, each more than the one before. `waiting`: also while an agent
 * waits for the person, for a while, and before something that is due soon. `always`: as long as Veynode runs there.
 * `working` and `waiting` also hold while the computer gets or gives files, and for ten minutes after the person did
 * something there from another device: in a terminal, in its files, on its screen, in a web tab or at a forwarded port.
 */
export const PREVENT_SLEEP = ["never", "working", "waiting", "always"] as const;
export type PreventSleep = (typeof PREVENT_SLEEP)[number];

export const SYNC_SINCE = ["week", "month", "all"] as const;
export type SyncSince = (typeof SYNC_SINCE)[number];

/** An App by its MCP server and the tool that opens it. */
type PinnedApp = { server: string; tool: string };

/** What a computer has for the first page besides its Apps, by the kind of tab each is. */
export const PINNED_TOOLS = ["disk", "terminal", "web"] as const;
export type PinnedTool = (typeof PINNED_TOOLS)[number];

/** What the person set in `config.json`, in Settings or by hand. */
export type Config = {
  terminal: TerminalConfig;
  /** How files look, to read and to write in. A node before `EDITORS_SINCE` does not say. */
  editor: EditorConfig;
  /** Whether agents may ask to use this computer's apps. */
  computerUse: boolean;
  /** Whether agents on the person's other computers may run commands here. A node before `COMMANDS_SINCE` does not say. */
  remoteCommands: boolean;
  /** Whether both Command keys, or both Ctrl keys, send the window in front to a chat, while `vn desktop` is open. */
  windowShots: boolean;
  /** Only Windows and a Mac have these three. Whether the taskbar or the Dock says which chats wait, and has the last ones in a menu. */
  taskbar: boolean;
  /** Whether Veynode has an icon beside the clock, or in the menu bar. */
  trayIcon: boolean;
  /** Whether the menu of a folder has "Open in Veynode", as long as Veynode is with the person's other apps. */
  folderMenu: boolean;
  /** The browser that is a tab beside a session. */
  web: WebConfig;
  /** Folders of this computer that the person keeps at hand in Files, by their paths. */
  favorites: string[];
  /** The Apps of this computer that the person wants on the first page, in the order they chose them. */
  pinnedApps: PinnedApp[];
  /** The same of its Files, Terminal and Browser. Without it the person has not chosen yet, and the page may show some. */
  pinnedTools?: PinnedTool[] | undefined;
  /** Whether it changes to a new version by itself, while nobody and no agent uses it. */
  autoUpdate: boolean;
  preventSleep: PreventSleep;
  /** Whether all sessions of its agents are chats here, also those begun elsewhere. */
  syncChats: boolean;
  /** Of these only the ones used in that time. */
  syncSince: SyncSince;
  /** Whether agents may name an App of the Marketplace by themselves. A node before `SUGGESTS_SINCE` does not say. */
  suggestApps: boolean;
  /** Whether it and another device may reach each other without the relay. A node before `ROUTES_SINCE` does not say. */
  directLines: boolean;
  /** Whether the person has the Git App here. It is called as in `OWN_APPS`. */
  git: boolean;
  /** Whether that gets new versions by itself, as long as `autoUpdate` lets Veynode do so. */
  gitAutoUpdate: boolean;
  /** This computer's, wherever it is shown. Without one it has the usual one of its kind. */
  icon?: ChosenIcon | undefined;
  /** What the person calls this computer, wherever it is shown. Without it, it is called as its system says. */
  name?: string | undefined;
  /** What in the file is not right, and is left out. */
  problem?: string;
};

export const defaultConfig: Config = {
  terminal: { theme: "Default", fontFamily: "JetBrains Mono", fontSize: 13 },
  editor: { theme: DEFAULT_EDITOR_THEME },
  computerUse: true,
  remoteCommands: false,
  windowShots: true,
  taskbar: true,
  trayIcon: true,
  folderMenu: true,
  autoUpdate: true,
  favorites: [],
  pinnedApps: [],
  preventSleep: "waiting",
  syncChats: false,
  syncSince: "month",
  suggestApps: true,
  directLines: true,
  git: true,
  gitAutoUpdate: true,
  web: { engine: AUTO_ENGINE, closedToAgents: [] },
};
