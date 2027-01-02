import type { AskingDevice, MyAccount, Provider, SignedInAs } from "./account";
import type {
  AppPage,
  AppResult,
  AppView,
  McpServerInfo,
  OwnApp,
  OwnAppState,
  ServerTools,
  ServerVersion,
  StoreApp,
} from "./apps";
import type { CommandSaid } from "./command";
import type { ComputerUse, ComputerUseStatus, DiskAccess, ScreenAnswer } from "./computer-use";
import type { Computer, Localhost, OnlyControlled, Route } from "./computers";
import type { Appearance, Config } from "./config";
import type {
  DiskAbout,
  DiskApp,
  DiskCopy,
  DiskFolder,
  DiskFound,
  DiskPlaces,
  DiskTree,
  FileWanted,
  InTrash,
  TrashCan,
} from "./disk";
import type { Notice, NoticesLet } from "./notices";
import type { Size } from "./pictures";
import type { ChosenIcon, Method, Params, PromptContent } from "./requests";
import type {
  Pull,
  Agent,
  AgentInfo,
  AgentSignIn,
  NamedAgent,
  SignInPage,
  Bench,
  BenchTab,
  ContextReport,
  GlobalTabs,
  LaterPart,
  LogPart,
  PastSession,
  QuotaLimit,
  Running,
  Session,
  SessionEvent,
  SessionState,
  StoreAgent,
  SubagentTalk,
  TaskDetail,
  ChatOutcome,
  SessionStatus,
} from "./session";
import type { ScheduledTask } from "./scheduled";
import type { PackedProject, ProjectAbout, ProjectPlace, Setup } from "./setup";
import type { Interrupted, Update } from "./update";
import type { WebEngines, WebSize } from "./web";

/** What a node says to an answer for a question that nobody waits on: the page tells it apart after a lost connection. */
export const NOT_OPEN = "This question is no longer open";

/** What each request answers. */
export type Results = {
  "agent/list": AgentInfo[];
  "agent/store": StoreAgent[];
  "agent/size": number | null;
  "agent/install": Session | null;
  "agent/update": null;
  "agent/add": null;
  "agent/remove": null;
  "agent/sign_ins": AgentSignIn[];
  "agent/sign_in": Session | null;
  "agent/sign_in_code": null;
  "agent/sign_in_stop": null;
  "session/create": Session;
  "session/set_up": Session;
  "session/setup": null;
  /** With `earlier` the entries are not all after `after`: a page has nothing before them now. */
  /** `commandsAs`: a name for its commands, as long as these are the same. Where the page knows it, `commands` is empty. */
  "session/open": { state: SessionState; commandsAs?: string | undefined } & LogPart;
  "session/earlier": LogPart;
  "session/later": LaterPart;
  "session/pick": SessionEvent[];
  "session/picture": PicturePart;
  "session/pulls": Record<string, Pull>;
  /** `next`: there are chats that were not searched yet. */
  "session/search": { found: FoundChat[]; next?: SearchedUpTo | undefined };
  /** Oldest first. `more`: there are older ones, which are not in it. */
  "session/find": { found: FoundMessage[]; more?: true };
  "session/call": SessionEvent[];
  "session/leave": null;
  "session/pause": null;
  "session/prompt": null;
  "session/send_later": null;
  /** The prompt as it was sent, or null when the agent has it already. */
  "session/unqueue": PromptContent[] | null;
  "session/sent": PromptContent[];
  "session/edit": null;
  "session/restore_preview": {
    id: string;
    skipped?: string[];
    omitted?: boolean;
    files: { path: string; remove: boolean }[];
  } | null;
  "session/edit_stops": string[];
  /** `prompt`: the one it was begun from, which is not in it. Empty for a copy of the whole chat. */
  "session/branch": { session: Session; prompt: PromptContent[] };
  /** As it is on the other computer. */
  "session/move": Session;
  "session/move_when_done": null;
  /** `gone`: the chat it is there. `waits`: it goes when its agent is done. `asks`: it stays until the person has chosen. */
  "session/move_back": { is: "gone"; chat: string } | { is: "waits" } | { is: "asks" };
  "session/stay": null;
  /**
   * Null: no copy of the repository is known there. `env`: files such as `.env`, which Git ignores here, by their paths
   * in the repository. `installs`: the command that gets the packages of the project. `elsewhere`: what another program
   * does in it, such as its agent in a terminal. The chat can only go after that. `stays`: what does not go along, in words.
   * `asks`: why it does not go back to where it was last without the person, in whole sentences.
   */
  "session/places":
    | (PlacesThere & {
        env: string[];
        installs?: string | undefined;
        elsewhere?: "works" | "asks" | undefined;
        stays: string[];
        asks: string[];
        back?: (NonNullable<PlacesThere["back"]> & BackThere) | undefined;
      })
    | null;
  /**
   * `has`: which of the commits are there. `agents`: those that are there. Of `back`, `agent`: the one it has there,
   * `env`: the files that were asked for, as hashes, `lock`: the command that installs, with the hash of the lock file.
   */
  "session/find_copy":
    | (PlacesThere & {
        has: string[];
        agents: string[];
        back?:
          | (NonNullable<PlacesThere["back"]> & {
              agent: string;
              env: Record<string, string>;
              lock?: string | undefined;
            })
          | undefined;
      })
    | null;
  "session/take": Session;
  /** Null: it never came. */
  "session/taken": Session | null;
  "session/cancel": null;
  "session/shell": null;
  "session/prompts": string[];
  "session/retry": null;
  "session/go_on": null;
  "session/stop_task": null;
  "session/task_detail": TaskDetail;
  "session/subagent": SubagentTalk;
  "session/subagent_call": SessionEvent[];
  "session/goal": null;
  "session/folders": null;
  "session/see_tasks": null;
  "session/answer": null;
  "session/disallow": null;
  "session/run": null;
  "session/secret": null;
  "session/configure": null;
  "session/agent": null;
  "session/open_empty": Session;
  "session/rename": null;
  "session/suggest_title": string;
  "session/archive": null;
  "session/pin": null;
  "session/icon": null;
  /** Null when the agent does not tell more than `SessionState.usage`. */
  "session/context": ContextReport | null;
  /** Null when the agent does not tell. Empty when no limit is known, as with an API key. "asleep": it does not run. */
  "session/quota": QuotaLimit[] | "asleep" | null;
  /** `reading`: the agent has not told all of them yet. Asked again, it goes on. */
  "history/list": { sessions: PastSession[]; more: boolean; reading: boolean };
  "history/import": Session;
  "session/remove": null;
  /** The id of the tab. */
  "bench/open": string;
  "bench/close": null;
  "bench/move": null;
  "bench/go": null;
  "bench/keep": null;
  "bench/list": BenchTab[];
  "bench/reopen": string;
  /** The id of the tab there. */
  "bench/send": string;
  "terminal/create": Session;
  "terminal/wsl": { distros: string[] };
  "terminal/open": null;
  "terminal/resize": null;
  "terminal/install": null;
  "terminal/restart": null;
  /** Null: its shell has not started. `fullScreen`: a program has all of it, and what that shows is not in `text`. */
  "terminal/look": { text: string; fullScreen: boolean } | null;
  "desktop/open": DesktopShown;
  "desktop/clipboard": string;
  "desktop/carry": boolean;
  /** Whether something took them. `comes`: the copy has begun. */
  "desktop/let_go": { took: boolean; comes: boolean };
  "desktop/take": DesktopHeld;
  "desktop/windows": DesktopWindow[];
  "desktop/capture": DesktopPicture;
  "desktop/picture": DesktopPicture;
  "desktop/apps": DesktopApp[];
  "agent/named": NamedAgent[];
  /** A PNG in base64. Null: it has none, or is not there any more. */
  "desktop/app_icon": string | null;
  /** Null: a computer that needs no setting up for it, or cannot have it. `isStale`: set up by another version. */
  "desktop/unlock": { isOn: boolean; isStale: boolean } | null;
  /** The name of the browser it is in. A page that is new there is empty, and has yet to go to its address. */
  /** `isYours`: see `yoursOf`. */
  /** `size`: what somebody has chosen for it, before who asks now. */
  "web/open": { engine: string; isYours: boolean; size?: WebSize | undefined };
  "web/watch": null;
  "web/host": null;
  "web/size": null;
  "web/moved": null;
  "web/icon": null;
  "web/install": null;
  "web/uninstall": null;
  "web/clear": null;
  "web/sites": { sites: string[] };
  "web/sign_out": null;
  "web/link": null;
  "window/open": null;
  "window/place": null;
  "channel/ack": null;
  "channel/close": null;
  "app/open": AppPage;
  "app/call": AppResult;
  "app/read": AppResult;
  /** What is in the file now. */
  "app/write": { version: string };
  /** Where it is, without links. */
  "app/file": { path: string };
  "app/note": null;
  "app/tools": null;
  "app/answer": null;
  "app/state": Record<string, unknown> | null;
  "app/keep_state": null;
  "config/set": null;
  "computer_use/status": ComputerUseStatus;
  "computer_use/settings": null;
  "computer_use/upgrade": null;
  /** Null: it needs no driver, or cannot use one. */
  "microphone/status": DesktopMicrophone | null;
  "microphone/change": DesktopMicrophone | null;
  "microphone/settings": null;
  "editor/themes": { folder: string; themes: EditorThemeFile[] };
  "editor/theme": EditorTheme;
  "editor/programs": EditorProgram[];
  "editor/open": null;
  "disk/status": DiskAccess | null;
  /** null: there is no connection to it. */
  "computer/route": Route | null;
  "localhost/open": { url: string };
  "localhost/close": null;
  "localhost/give": null;
  "disk/settings": null;
  "disk/restart": null;
  "computer_use/stop": null;
  "computer_use/run": ScreenAnswer;
  "computer_use/release": null;
  "store/apps": StoreApp[];
  "store/picture": string | null;
  "server/add": null;
  "server/edit": null;
  "server/remove": null;
  "server/switch": null;
  "server/share": null;
  /** The page to sign in on, for a browser on that computer. Null: it wants a client first (`needsClient`). */
  "server/sign_in": string | null;
  /** The id of its tab. Null: as above. */
  "server/sign_in_tab": string | null;
  "server/connect": null;
  "server/version": ServerVersion;
  "server/update": null;
  "own_app/update": null;
  "server/logo": string | null;
  "server/stay": null;
  "server/tools": ServerTools;
  "server/view": AppView;
  "server/read": AppResult;
  "server/call": AppResult;
  "server/cancel": null;
  "server/rest": null;
  "server/let_go": null;
  "command/start": Pick<CommandSaid, "terminal" | "title">;
  "command/use": CommandSaid;
  "command/cancel": null;
  "command/end": null;
  "chat/begin": { chat: string };
  "chat/send": { status: SessionStatus };
  "chat/outcome": ChatOutcome;
  "chat/stop": null;
  "account/read": MyAccount | null;
  "account/sign_up": SignedInAs;
  "account/sign_in": SignedInAs;
  "account/verified": SignedInAs | null;
  "account/recover": SignedInAs;
  "account/start_over": SignedInAs;
  "account/forgot": null;
  "account/login_code": { code: string; until: number };
  "account/controlled_code": { code: string; until: number };
  /** `page`: the address that is scanned. `key`: how to ask for who has. `until`: when it is good no more. */
  "account/show_scan": { page: string; key: string; until: number };
  "account/scanned": AskingDevice | null;
  "account/let_in": null;
  /** `word`: what the person compares with the page. `key`: how to ask for the answer. */
  "account/ask_page": { page: string; word: string; key: string };
  "account/page_answer": { code: string; email: string } | null;
  "account/peek": { email: string; controlled?: true };
  "account/join": null;
  "account/change_password": null;
  "account/set_password": null;
  "account/recovery_code": { code: string };
  "account/password_off": { code: string };
  "account/remove_device": null;
  "account/remove_passkey": null;
  "account/providers": Provider[];
  "account/disconnect": null;
  "account/sign_out": null;
  /** `mailed`: it goes with the link in a mail. Else it is gone. */
  "account/delete": { mailed: boolean };
  /** Null: it is still as `known` says. */
  "file/read": FileContent | null;
  "file/part": null;
  "file/write": WrittenFile;
  "file/list": FileListing | null;
  "file/find": FoundFiles;
  "file/where": string | null;
  /** Null: it is still the known version. */
  "disk/places": DiskPlaces | null;
  "disk/list": DiskFolder | null;
  "disk/find": DiskFound;
  "disk/look": FileContent;
  "disk/about": DiskAbout;
  /** Where it is now. */
  "disk/apps": DiskApp[];
  "disk/open": null;
  /** Where the new one is. */
  "disk/compress": string;
  "disk/extract": string;
  "disk/rename": string;
  "disk/trash": InTrash;
  "disk/put_back": null;
  "disk/trashed": TrashCan;
  "disk/restore": null;
  "disk/empty_trash": null;
  /** `same`: these names are there already, and nothing was done yet. `made`: where they are now. `comes`: `copies` tells it. */
  "disk/move": { same: string[]; made: string[]; comes?: true | undefined; replaced?: InTrash | undefined };
  /** The same. Without any it has begun, and `copies` tells how it goes. */
  "disk/copy": { same: string[] };
  "disk/stop": null;
  "disk/drag_soon": null;
  /** `lifted`: false when the button was up already. The others are as with `desktop/let_go`. */
  "disk/drag_out": { lifted: boolean; took: boolean; comes: boolean };
  "disk/drag_back": null;
  "disk/give": null;
  "disk/walk": DiskTree;
  "disk/piece": null;
  "folder/list": Folder;
  "folder/create": Folder;
  "folder/project": Params<"folder/same"> | null;
  "folder/same": string | null;
  "folder/state": ProjectState | null;
  "folder/compare": ProjectCompared[];
  "project/about": ProjectAbout | null;
  "project/place": ProjectPlace;
  "project/pack": PackedProject;
  "project/packed": null;
  "project/env": { path: string; data: string }[];
  "project/set_up": Setup;
  "project/stop": null;
  "folder/icon": null;
  "notices/set": null;
  "notices/remove": null;
  "notices/attend": null;
  "notices/allow": { let: NoticesLet };
  "notices/show": null;
  "scheduled/set": string;
  "scheduled/remove": null;
  "scheduled/run": null;
  "scheduled/pause": null;
  "scheduled/see": null;
  "scheduled/forbid": null;
  "scheduled/result": string | null;
  "update/check": null;
  /** Those that it would break into: then it did nothing. */
  "update/now": Interrupted;
};

/** `bytes`: how many all of it has. */
export type PicturePart = { mimeType: string; bytes: number };

export type FileContent =
  /** Nothing is there, or not any more. */
  | { kind: "missing"; version: string }
  /**
   * `cut`: this is only the beginning of it. `bytes`: so many all of it has, which comes with `file/part`. Since 66.
   * `edit`: it can be changed with `file/write`. Since 101.
   */
  | { kind: "text"; version: string; text: string; cut: boolean; bytes?: number; edit?: true }
  /**
   * `data`: in base64. `of`: so large, in px, is the picture itself, where a copy would do. `edit`: as above, of an SVG
   * that was asked for as it is.
   */
  | { kind: "picture"; version: string; mimeType: string; data: string; of?: Size | undefined; edit?: true }
  /** A video or a sound, which `within` changes nothing of. What is in it comes with `file/part`. */
  | { kind: "media"; version: string; mimeType: string; bytes: number }
  /** What a page cannot show: nothing of the above, or too large. `bytes`, `mimeType`: to save it, as above. Since 66. */
  | { kind: "other"; version: string; why: "format" | "size"; bytes?: number; mimeType?: string };

/** `changed`: nothing was written, as somebody else had changed the file before. `now`: what is in it. */
export type WrittenFile = { kind: "saved"; version: string; bytes: number } | { kind: "changed"; now: FileContent };

/** A folder that was asked for and is not here cannot be opened, or is gone. */
export type FileListing = { version: string; folders: { path: string; entries: FileEntry[] }[] };

/** `ignored`: Git does not keep it. */
export type FileEntry = { name: string; folder?: true; ignored?: true };

/** Of a chat, the message that was found: the entry it begins with, when that was, and a line of it. */
export type FoundChat = { sessionId: string; seq: number; at: number; text: string };
/** The entry that a message begins with, and when that was. */
export type FoundMessage = Pick<FoundChat, "seq" | "at">;
/** The last chat that was searched, by when it was used last. */
export type SearchedUpTo = { at: number; id: string };

/** `more`: these are not all, or not every folder was looked at. */
export type FoundFiles = { paths: string[]; more: boolean };

export type Folder = {
  path: string;
  parent: string | null;
  folders: { name: string; path: string }[];
  /** macOS keeps it from Veynode, as the person said no there: nothing is known of what is in it. */
  isKept?: true;
};

/** The folders that were given an icon of their own, by path. */
export type FolderIcons = Record<string, ChosenIcon>;

/** What a computer runs: for the names of its keys and what they do, and for which Apps it can have. */
export type DesktopSystem = "mac" | "linux" | "windows";
/** What kind of computer it is, for its icon. `mini`: a small box, such as a Mac mini. `cloud`: rented, at one of those known. */
export type ComputerForm = "laptop" | "desktop" | "mini" | "server" | "cloud";
/** Specific Apple Mac hardware model, for a richer default icon. Undefined on non-Macs or other Mac models. */
export type MacModel = "macbook-pro" | "macbook-air" | "mac-mini" | "mac-studio";
export type ScreenDisplay = { id: string; name: string };
/**
 * Where a page can speak into a computer only through a driver for sound. `device`: what its apps have to use as their
 * microphone. `missing`: why it does not work. There is no `driver`, the computer has to `restart` for it, or it is the
 * computer's `speaker`.
 */
export type DesktopMicrophone = { device: string } | { missing: "driver" | "restart" | "speaker" };
/**
 * `displays`: those to choose from, the main one first, and none where all are shown as one. `display`: the one that is
 * shown. `windows`: `desktop/windows` and `desktop/capture` work there, `files`: `desktop/carry` and `desktop/take`, and
 * `takes`: the second, also without the first. `window`: the one that is shown, as `agent` asked. With `stills` no stream
 * comes, and the page asks `desktop/capture` for it again and again.
 */
export type DesktopShown = {
  window?: string;
  stills?: boolean;
  windows?: boolean;
  files?: boolean;
  takes?: boolean;
  system: DesktopSystem;
  displays?: ScreenDisplay[];
  display?: string | undefined;
};
/** Files that are dragged there. `folders`: those that are one. */
export type DesktopHeld = { paths: string[]; folders: string[] };
/** A window there, for a picture of it. */
export type DesktopWindow = { id: string; app: string; title: string };
/** `changed`: when, in ms. `problem`: why it cannot be used. */
export type EditorThemeFile = { name: string; changed: number; problem?: string | undefined };
/** What is used of a theme of VS Code. `tokenColors` is only looked at by what colours the code. */
export type EditorTheme = { type: "light" | "dark"; colors: Record<string, string>; tokenColors: object[] };
export type EditorProgram = { id: string; name: string };
/** An app that is installed there. `runs`: it is open now. */
export type DesktopApp = { id: string; name: string; runs: boolean };
/** `data` is base64. */
export type DesktopPicture = { data: string; mimeType: string };

/**
 * Where a chat from another computer can go on. `copy`: the repository as it is there. `beside`: the new folder there
 * would be, or one with a number behind it. `taken`: why it cannot work in the copy itself. `back`: the chat it was there
 * before, with its folder, and why it cannot go back to that: the folder or the chat `there` have changed since, or
 * the one `here` is on another branch or has lost commits.
 */
export type PlacesThere = {
  copy: string;
  beside: string;
  taken?: "changes" | "work" | undefined;
  back?:
    | { chat: string; folder: string; taken?: "changes" | "work" | "chat" | "branch" | "unread" | undefined }
    | undefined;
};

/** How a repository is, in the folder where one works. */
export type ProjectState = {
  head: string;
  /** The last ones, `head` the first. */
  commits: string[];
  /** When the last one was made. */
  committedAt: number;
  /** Empty when it is on none. */
  branch: string;
  /** How many files are not committed, new ones too, and when the last of these was written. */
  changes: number;
  changedAt?: number | undefined;
  /** All of its files, those not committed too. Undefined: that would take too long, or Git is in the middle of something. */
  tree?: string | undefined;
  /** The chat that worked in it last, of those that are not put away. */
  chat?: string | undefined;
};
/**
 * How a repository is to another one. `ahead`: how many of its commits that one does not have, and `behind` the other way
 * round; undefined where it cannot say. `had`: a chat went from the one to the other when that was as it is now: in this
 * `folder`, or another one of this `computer`. `onBranch`: its last commit is on a branch here, but not on the one that is
 * worked on.
 */
export type ProjectCompared = {
  ahead?: number | undefined;
  behind?: number | undefined;
  had?: "folder" | "computer" | undefined;
  onBranch?: true | undefined;
};

/**
 * How a file such as `.env` differs from the one where a chat was before: there is none there, only the one here has
 * `changed` since both were the same, or `both` have.
 */
export type EnvChange = { path: string; is: "new" | "changed" | "both" };
/** `agent`: the one that would go on there. `installs`: the command, if the lock file there is another one. */
type BackThere = { agent: string; env: EnvChange[]; installs?: string | undefined };

/** How much of a chat, with its changes, has left for the other computer. With all of it that one still lays it out. */
export type MoveSent = { sessionId: string; done: number; bytes: number };

/** What a node sends: the answer to a request, or something that happened. */
export type NodeMessage =
  | { id: number; result: Results[Method] }
  | { id: number; error: string }
  /** The first message on every connection. */
  | {
      event: "hello";
      protocol: number;
      /** `OLDEST_PROTOCOL` of that node. */
      oldest: number;
      agents: Agent[];
      /** Those that were removed: their chats are still there. */
      removedAgents: Agent[];
      /** All of them, or with `gone` only those that have changed since the `hello` that the page named. */
      sessions: Session[];
      /** Those of that `hello`, or told of since, that are not there any more. */
      gone?: string[] | undefined;
      /** What a page says as `since` with its next connection, if it still has these. Undefined from a node before 169. */
      toldAs?: string;
      /** Undefined from a browser that is a device by itself: it has no tabs. */
      global?: GlobalTabs;
      /** Of the chats where something does. What is in `global` is not in it. Undefined from a node before 79, and as `global`. */
      running?: Running[];
      folderIcons: FolderIcons;
      servers: McpServerInfo[];
      /** Undefined from a node before 104, which has their programs in itself. */
      ownApps?: Record<OwnApp, OwnAppState>;
      config: Config;
      computerUse: ComputerUse | null;
      /** Whether it has what it takes for agents to use its apps. `config.computerUse` says whether they may. */
      hasScreen: boolean;
      /** Its id in the account, by which the others know it. Undefined without an account, and from a node before 129. */
      device?: string | undefined;
      /** What this computer's system calls it. The person may call it something else: `Config.name`. */
      name: string;
      /** Undefined from a node before 0.2.0-beta.22, and as `global`. */
      system?: DesktopSystem;
      /** Undefined from a node before 140. */
      form?: ComputerForm | undefined;
      /** Specific Mac hardware model, when detected. Undefined from a node before 146. */
      macModel?: MacModel | undefined;
      /** Irreversible local hash of this computer's stable machine ID, for consistent color assignment across re-adds. Undefined from a node before 146 or when unavailable. */
      machineHash?: string | undefined;
      /** Whether it has a desktop that `desktop/open` can show. */
      hasDesktop: boolean;
      /** Whether it can be kept from falling asleep, as `config.preventSleep` says. Undefined from one before 63. */
      canPreventSleep?: boolean;
      /** Whether the person can drag files out of this page to the apps of the computer (`disk/drag_out`). */
      dragsOut?: boolean;
      /** Undefined as `global`. */
      webEngines?: WebEngines;
      /** Undefined from a node before 0.2.0-beta.12, and from one in development. */
      update?: Update | undefined;
      scheduled: ScheduledTask[];
      /** As the event `copies`. Undefined from a node before 123. */
      copies?: DiskCopy[] | undefined;
      /** The others of the person's account. Only a page on the computer itself hears of them. */
      computers: Computer[];
      /** The id that those know this one by. Undefined as `computers` is empty, and from a node before 91. */
      here?: string | undefined;
      /** Only where this computer itself is only controlled, and told only to a page on it. */
      controlled?: OnlyControlled | undefined;
      /** Undefined from a node before 127, and for a page that another computer brought. */
      localhosts?: Localhost[];
    }
  /** A session is new or its line in the list changed. */
  | { event: "session"; session: Session }
  | { event: "session_removed"; sessionId: string }
  /** Its icons, and those of `state` and `hello`, may be left out: see `told-icons.ts`. */
  | { event: "global"; bench: Bench }
  /** What runs beside a chat has changed. With nothing in it, nothing does any more. */
  | { event: "running"; running: Running }
  /** All of them, after one changed. */
  | { event: "folder_icons"; folderIcons: FolderIcons }
  /** Those that are installed, after one came or went. */
  | { event: "agents"; agents: Agent[]; removedAgents: Agent[] }
  /** The page on which the person signs in to an agent, as `agent/sign_in` asked. */
  | ({ event: "agent_sign_in"; agent: string } & SignInPage)
  | { event: "servers"; servers: McpServerInfo[] }
  | { event: "own_apps"; ownApps: Record<OwnApp, OwnAppState> }
  | { event: "config"; config: Config }
  | { event: "update"; update: Update }
  /** All of them, after one changed or ran. */
  | { event: "scheduled"; scheduled: ScheduledTask[] }
  /** The agent of a chat that this page has open changes how the page looks, as the person asked it to. */
  | { event: "appearance"; appearance: Appearance }
  | {
      event: "computers";
      computers: Computer[];
      here?: string | undefined;
      controlled?: OnlyControlled | undefined;
    }
  /** All that is open now with `localhost/open`. */
  | { event: "localhosts"; localhosts: Localhost[] }
  /** An agent began to use this computer's apps, or is done with it. */
  | { event: "computer_use"; using: ComputerUse | null }
  /** The person at that computer ended what the agent of this session does there. For the computer the session is on. */
  | { event: "computer_use_stopped"; sessionId: string }
  /** All files that are on their way here, and for a moment those that have come. */
  | { event: "copies"; copies: DiskCopy[] }
  /** The chats that are being sent to another computer now, once that takes a moment. */
  | { event: "moves"; moves: MoveSent[] }
  /** Of the files that this page gives on that channel. */
  | { event: "file_wanted"; channel: number; want: FileWanted }
  /** A desktop's channel has ended. `taken`: another page has the control now. */
  | { event: "desktop_closed"; channel: number; taken: boolean }
  | { event: "web_engines"; webEngines: WebEngines }
  /** The page of a tab is not on this channel any more. `taken`: another page of the web app shows it now. */
  | { event: "web_closed"; channel: number; taken: boolean; why?: string | undefined }
  /** An agent is about to use this page, which runs nowhere yet. For a window that shows its chat: see `web/host`. */
  | { event: "web_wanted"; sessionId: string; tabId: string; url: string }
  /** For a connection that asked for it: see `notices/set`. */
  | { event: "notice"; notice: Notice }
  /** For the sessions this connection has open. */
  /** The agent uses a tool that an App has in itself, and this page has that open: `app/tools`. The answer is `app/answer`. */
  | {
      event: "app_call";
      call: string;
      sessionId: string;
      appId: string;
      tool: string;
      arguments: Record<string, unknown>;
    }
  | { event: "state"; sessionId: string; state: Partial<SessionState> }
  | { event: "log"; sessionId: string; entries: SessionEvent[] }
  /** Its log is gone from this entry on (`session/edit`): what a page has of it is to be read anew. */
  | { event: "log_cut"; sessionId: string; seq: number };
