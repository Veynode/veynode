/** Raise it with every change to a message or a channel. */
export const PROTOCOL_VERSION = 169;
/** Since when an edit can also restore files from before the prompt. */
export const RESTORE_FILES_SINCE = 162;
/** The oldest version this one still speaks with. Raise it to the one above, unless the change only added something. */
export const OLDEST_PROTOCOL = 56;
/** Since when what the person has sent can be changed, and a new chat begun from there. */
export const EDITS_SINCE = 77;
/** Since when changing a message can stop what runs in the background from before it: `session/edit_stops`. */
export const EDIT_STOPS_SINCE = 159;
/** Since when a prompt has its id in the log too, so a page that shows it before that knows it again. */
export const PROMPT_IDS_SINCE = 78;
/** Since when a chat can be pinned: `session/pin`. */
export const PINS_SINCE = 82;
/** Since when a chat can have more folders than one: `session/folders`. */
export const FOLDERS_SINCE = 83;
/** Since when a page that nobody sees can do without what is said: `session/pause`. */
export const PAUSES_SINCE = 85;
/** Since when the apps of a computer can be named: `desktop/apps`. */
export const APPS_SINCE = 86;
/** Since when a Mac says whether its agents and terminals get at every file: `disk/status`. */
export const DISK_SINCE = 88;
/** Since when it starts again for that (`disk/restart`), and says which folders macOS keeps from it. */
export const KEPT_FOLDERS_SINCE = 102;
/** Since when it asks in the chat for what macOS wants before an agent can use its apps: `AskCard.system`. */
export const ASKS_TO_PERMIT_SINCE = 102;
/** Since when somebody can look at a web page that another one has: `web/watch`. */
export const WATCHES_SINCE = 104;
/** Since when a scheduled task can go on in a chat that is there: `ScheduledConfig.chat`. */
export const TASKS_IN_CHATS_SINCE = 104;
/** From here on what an agent asks the person to do by hand can be refused, and not only skipped. */
export const REFUSALS_SINCE = 90;
/**
 * Since when an App beside a chat can be of a server on another computer. Both have to be this new: one from before does
 * not know `of` in a request, and would take its own server of that name. Since then a node also knows what is meant
 * by the name of an app or a server "on" another computer.
 */
export const SERVERS_ELSEWHERE_SINCE = 91;
/** Since when every agent says how one signs in to it, and none needs a terminal for that which can do without. */
export const SIGN_IN_WAYS_SINCE = 95;
/** The answer about a sign-in to an agent that is not going on, and of whose end nothing is known. */
export const NO_SIGN_IN = "This sign-in is over. Begin it again";
/** Since when a computer says which version of an App it has, and gets a newer one: `server/version`, `server/update`. */
export const APP_VERSIONS_SINCE = 94;
/** Since when Git is a package of its own, with versions, `gitAutoUpdate` and `own_app/update`. */
export const GIT_PACKAGE_SINCE = 104;
/** Since when it can be set whether agents name an App of the Marketplace by themselves: `suggestApps`. */
export const SUGGESTS_SINCE = 105;
/** Since when the window of `vn desktop` has the page of an agent from its start: `web/host`. */
export const HOSTS_SINCE = 106;
/** Since when an agent and its models can be named: `agent/named`. */
export const NAMES_AGENTS_SINCE = 107;
/** Since when a chat keeps what its Apps say of their state: `app/state`, `app/keep_state`. */
export const VIEW_STATES_SINCE = 110;
/** Since when a page says which tools the open Apps have in themselves: `app/tools`. */
export const OPEN_APPS_SINCE = 111;
/** Since when a terminal can be one of WSL: `terminal/wsl`. */
export const WSL_SINCE = 115;
/** Since when it can be set what Windows or a Mac shows of Veynode around its window: `taskbar`, `trayIcon`, `folderMenu`. */
export const AROUND_SINCE = 117;
/** Since when a page can speak into a Mac and into Windows: `microphone/status`, `microphone/change`. */
export const MICROPHONE_SINCE = 118;
/** Since when a node says how it reaches another computer, and can be kept to the relay: `computer/route`, `directLines`. */
export const ROUTES_SINCE = 120;
/** Since when a node is told that the person has looked at a tab of the agent's: `bench/keep`. */
export const KEEPS_TABS_SINCE = 124;
/** Since when an App can give the chat a video or a sound that its server has just made: `app/file`. */
export const APP_FILES_SINCE = 125;
/** Since when what is at `localhost` on one computer can be opened on another: `localhost/open`, `localhost/give`. */
export const LOCALHOSTS_SINCE = 127;
/** Since when a page can look through all of a computer and have files go from one to another: `disk/list`, `disk/copy`. */
export const BROWSES_SINCE = 126;
/** Since when a chat can go on at another computer: `session/move`. */
export const MOVES_SINCE = 129;
/** Since when a computer knows the folder of a project that another one has too: `folder/project`, `folder/same`. */
export const SAME_PROJECT_SINCE = 130;
/** Since when it says how far the work on a project is there: `folder/state`, `folder/compare`. */
export const PROJECT_STATE_SINCE = 132;
/** Since when a project can be brought to a computer that does not have it: `session/set_up`, `project/about`. */
export const SETS_UP_SINCE = 134;
/** Since when a file that is only looked at has a tab that the next one takes over: `preview` of `bench/open`. */
export const PREVIEWS_SINCE = 135;
/** Since when files have a theme, and open in the editors that are installed there: `editor`, `editor/themes`, `editor/open`. */
export const EDITORS_SINCE = 136;
/** Since when a terminal in a tab can start in a folder, with an agent's own program or a Linux: `start` of `bench/open`. */
export const TERMINAL_TABS_SINCE = 137;
/** Since when a session can begin empty (`session/open_empty`), and `session/agent` adds a chat to a terminal. */
export const EMPTY_SESSIONS_SINCE = 138;
/** Since when a session can have more than one chat: see `Session.full`. */
export const MORE_CHATS_SINCE = 139;
/** Since when a session that began empty stays one of tabs: its chats are in them. */
export const TAB_CHATS_SINCE = 152;
/** Since when `session/open_empty` takes a title and an icon. */
export const NAMED_SPACES_SINCE = 153;
/** Since when a desktop tells who controls it of a copy there. Without that, a page's own paste could overwrite it. */
export const CLIPBOARD_SINCE = 143;
/** Whether this version and that of somebody's `hello` still speak with each other. */
export const speaksWith = ({ protocol, oldest }: { protocol: number; oldest: number }): boolean =>
  OLDEST_PROTOCOL <= protocol && oldest <= PROTOCOL_VERSION;
/** Since when a node says the pull requests of its chats' branches: `session/pulls`. */
export const PULLS_SINCE = 158;
/** Since then a node finds what was said in its chats: `session/search`. */
export const SEARCHES_CHATS = 71;
/** Since then it finds all the messages of one chat that have the words: `session/find`. */
export const FINDS_IN_CHAT = 84;
/** Since then a page that is watched from elsewhere takes files and gives them: `Veynode.file` and `Veynode.download`. */
export const PAGE_FILES = 74;
/** Since then a page that is watched from elsewhere has its browser's own developer tools beside it: `Veynode.tools`. */
export const PAGE_TOOLS = 103;
/** Since then the size that somebody has chosen for a page is known to who shows it next: `web/size`. */
export const PAGE_SIZES = 103;
/** Since then `computer_use` keeps to `closedToAgents` too, where a browser shows its address. */
export const GUARDS_BROWSERS = 81;
/** Since then a node has a sign-in to an MCP server go on in a tab of its own: `server/sign_in_tab`. */
export const SIGNS_IN_TABS = 81;
/**
 * What never changes, whatever is raised: `protocol`, `oldest`, `name` and `update` of `hello`, the event `update`, and
 * the requests `update/check` and `update/now` with their answers, as 0.2.0-beta.12 has them (update.test.ts). With
 * these a page can bring a computer that is too old for it to the newest version. An optional field may be added.
 */
export const NEVER_CHANGES: ReadonlySet<string> = new Set(["hello", "update", "update/check", "update/now"]);
/** The code a node closes a socket with whose page did not say its key: it hears and says nothing. */
export const LOCKED = 4001;
/** Before that key, as the protocols of a page's socket: see `RELAY_PROTOCOL`. */
export const LINK_PROTOCOL = "veynode-link";

export * from "./account";
export * from "./computer-look";
export type * from "./acp";
export * from "./apps";
export * from "./base64url";
export * from "./ask-card";
export * from "./channels";
export * from "./command";
export * from "./computer-use";
export * from "./computers";
export * from "./config";
export * from "./disk";
export * from "./gateway";
export * from "./left-out";
export * from "./letters";
export * from "./links";
export * from "./media";
export * from "./mentioned";
export * from "./mentions";
export * from "./messages";
export * from "./newer-tabs";
export * from "./notices";
export * from "./paths";
export * from "./pictures";
export * from "./pulse";
export * from "./relay";
export * from "./requests";
export * from "./scheduled";
export { NO_ZOOM } from "./no-zoom";
export {
  type AppCsp,
  sandboxDocument,
  sandboxResponse,
  sandboxUrl,
  SHARED_SANDBOX,
  sharedSandboxResponse,
} from "./sandbox";
export * from "./session";
export * from "./setup";
export * from "./told-icons";
export * from "./selection";
export * from "./update";
export * from "./values";
export * from "./web";
export * from "./window";
/** Since then a plan that is asked about has a tab of its own: `bench/open` with `plan`. */
export const PLAN_TABS_SINCE = 144;
/** Since then one can ask for more of a task: `session/task_detail`. */
export const TASK_DETAILS_SINCE = 145;
/** Since this a Windows can be set up to be unlocked from afar. */
export const UNLOCK_SINCE = 147;
/** Since when the tabs of a session can be asked for without opening it: `bench/list`. */
export const TAB_LIST_SINCE = 149;
/** Since then the Trash can be looked into: `disk/trashed`. */
export const TRASH_SINCE = 154;
/** Since then files are opened with an app of that computer, compressed and extracted, and folders are kept as favorites. */
export const FILE_ACTIONS_SINCE = 156;
/** Since then the bytes of files and pictures come on a stream of their own, so several can be asked for at once. */
export const BYTES_ASIDE_SINCE = 157;
/** Since then a subagent has a tab of its own: `bench/open` with `subagent`, `session/subagent`. */
export const SUBAGENT_TABS_SINCE = 160;
/** Since then the last lines of a terminal can be asked for without opening it: `terminal/look`. */
export const TERMINAL_LOOKS_SINCE = 163;
/** Since then a computer keeps which of its Apps are on the first page: `Config.pinnedApps`. */
export const PINNED_APPS_SINCE = 164;
/** Since then also which of its Files, Terminal and Browser are there: `Config.pinnedTools`. */
export const PINNED_TOOLS_SINCE = 168;
/** Since then agents on the person's other computers can run commands on one that they have opened to that, and give work to chats there: `command/start`, `chat/begin`. */
export const COMMANDS_SINCE = 166;
/** Since then a terminal or a web page of another computer can be beside a chat: `bench/open` with `far`. */
export const FAR_TABS_SINCE = 167;
