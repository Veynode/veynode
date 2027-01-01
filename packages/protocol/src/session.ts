import type {
  ContentBlock,
  ElicitationSchema,
  PermissionOption,
  SessionConfigOption,
  SessionUpdate,
  StopReason,
  ToolCallUpdate,
} from "./acp";
import type { AppCall, AppNote, AppResult, OwnApp } from "./apps";
import type { Answer, ChosenIcon } from "./requests";
import type { SettingUpNow, Setup } from "./setup";
import type { PageIcon } from "./web";

/** A coding agent this computer can run. `inTerminal`: the person has its own program, which a terminal can start. */
export type Agent = {
  id: string;
  name: string;
  inTerminal?: boolean;
  /** The mark of one that Veynode has none for, as a data URL: a shape, to be drawn in the colour of the text. */
  icon?: string | undefined;
};

/**
 * What of an agent can stand after an @. `models`: as far as they are known, and none of one that has very many.
 * `signedOut`: nobody is signed in to it, as far as that is known.
 */
export type NamedAgent = Pick<Agent, "id" | "name"> & { models: { id: string; name: string }[]; signedOut?: true };

/** How a chat that was given work is doing. `outcome`: how that came out, with what its agent said last. */
export type ChatOutcome = {
  status: SessionStatus;
  outcome?: { how: "done" | "failed" | "stopped"; text?: string | undefined } | undefined;
};

/** How an agent is on this computer. What it does not say is left out. */
export type AgentInfo = Agent & {
  installed: boolean;
  version?: string | undefined;
  signedIn?: boolean | undefined;
  /** How to sign in, in a terminal. */
  signIn: string;
  /** Its own program does that: `agent/sign_in` without a `way` opens a terminal with it. */
  signsIn?: true | undefined;
  /** It can update itself: `agent/update`. */
  updates?: true | undefined;
  /** Veynode does not work with a version this old. */
  tooOld?: true | undefined;
  /** It is not installed, and `agent/install` gets it with the command of its maker. */
  installs?: true | undefined;
  /** The person got it from the Marketplace, or added a program of their own. Then it can be removed, and `agent/sign_in` works. */
  added?: "store" | "own" | undefined;
};

/** An agent of the public registry of ACP, for this computer. */
export type StoreAgent = Pick<Agent, "id" | "name" | "icon"> & {
  /** Who makes it. */
  by: string;
  version: string;
  license?: string | undefined;
  website?: string | undefined;
  /** The version that is here. */
  installed?: string | undefined;
  /** False: there is none for this kind of computer, or nothing to tell by that it is the right file. */
  canInstall: boolean;
};

/** A way to sign in to an agent, of several the first is the one to take. `browser`: the agent opens a page in the browser of its computer. `key`: with a key. */
export type AgentSignIn = {
  id: string;
  name: string;
  detail?: string | undefined;
  place: "terminal" | "browser" | "key";
  /** What it wants for `key`. None: nobody knows what they are called. `isPlain`: it is no secret. */
  variables?: { name: string; label?: string | undefined; isPlain?: true; isOptional?: true }[] | undefined;
  /** As nearly everybody does it: it begins without a question. */
  isUsual?: true | undefined;
  /** The agent has a key from this one. */
  isUsed?: true | undefined;
};

/** Where the person signs in to an agent. `words`: what it says of that. */
export type SignInPage = {
  url: string;
  words?: string | undefined;
  /** To be written there. */
  code?: string | undefined;
  /** The page may give one, for `agent/sign_in_code`. */
  takesCode?: true | undefined;
};

/** `waiting`: it asked something and goes on once the person answers. */
export type SessionStatus = "idle" | "running" | "waiting";

/** The pull request on GitHub of the branch a chat worked on. `checks`: only while it is open, and where it has any. */
export type Pull = {
  number: number;
  state: "open" | "draft" | "merged";
  checks?: { total: number; failed: number; running: number };
};

/** A session as a list shows it. */
export type Session = {
  id: string;
  /** Without one there is no conversation: a shell has the page, or with `onlyTabs` the tabs. `session/agent` adds one:
   * to a terminal as its own, to tabs in one more of them. */
  agent?: string;
  /** It has no terminal of its own either, and is what is in its tabs. `first`: the kind of the first one, for its icon. */
  onlyTabs?: { first?: BenchTab["kind"] | undefined } | undefined;
  /** A terminal that is there only to sign in to this agent. */
  signsInTo?: string;
  /** A terminal that is there to install this agent. `runs`: what does it goes on now. */
  installs?: { agent: string; name: string; runs?: true | undefined } | undefined;
  /** The folder it works in, an absolute path. */
  cwd: string;
  /** Others that its agent works in too, absolute paths. */
  folders?: string[] | undefined;
  /** Nobody chose a folder: `cwd` is one of its own, empty at first, or the home folder for a terminal. */
  noFolder?: true;
  title: string;
  /** The one the person gave it. Without it a chat has its agent's mark. */
  icon?: ChosenIcon | undefined;
  status: SessionStatus;
  /** Only while it is `waiting`. */
  asking?: Asking | undefined;
  /** The Git branch its agent worked on, as it was when its last turn ended. */
  branch?: string | undefined;
  /** What its agent said last, or why that failed: the beginning, in plain words. Nothing while nobody has said a word. */
  said?: string | undefined;
  /** Its last turn failed or was cut off, and it does not go on by itself. Only while it is `idle`. */
  failed?: true | undefined;
  /**
   * What it asked the person to do by hand, until they say how it went. Its turns may go on meanwhile. `runs`: they have
   * started its command.
   */
  takeover?: (Takeover & { requestId: string; runs?: true | undefined }) | undefined;
  /**
   * An agent or a workflow of its own goes on in the background, also while it is `idle`. Not said of a command alone:
   * that may be a server, which never ends.
   */
  background?: true | undefined;
  createdAt: number;
  updatedAt: number;
  /** Since when it has had something to do, in the background too. Only while it does; no node says it before 121. */
  busySince?: number | undefined;
  /** When it last had nothing left to do, in the background neither. */
  endedAt?: number | undefined;
  /** When it last began to wait for the person: it stays known once they have answered. No node says it before 122. */
  askedAt?: number | undefined;
  /** Its agent was done, or failed, and the person has not looked at it since, on no device. */
  unseen?: true | undefined;
  /** Since when the person has it put away: it is among the archived ones, until something happens in it again. */
  archivedAt?: number | undefined;
  /**
   * It goes on at that computer once its agent is done (`session/move_when_done`). `why`: what else it waits for, or why
   * it did not go when it `failed`.
   */
  move?: { computer: string; why?: string | undefined; failed?: true | undefined } | undefined;
  /** Its project is still on its way to this computer, or could not come. What the person writes waits until it is there. */
  settingUp?: SettingUpNow | undefined;
  /** The computer it was at last, by its id in the account: it can move back there (`session/move_back`). */
  wasOn?: string | undefined;
  /** Since when the person has it at the top of the list. One that is put away meanwhile comes back to there. */
  pinnedAt?: number | undefined;
  /** A side chat of that session: it is in a tab there, and in no list. */
  parentSessionId?: string;
  /**
   * No side chat, but one more chat of that session: it has an agent of its own choice, works as any other, and stays when
   * its tab is closed. Since `MORE_CHATS_SINCE`.
   */
  full?: true | undefined;
  /** The agent of that chat began it, to give it work. That one may be gone, or on another computer. */
  startedBy?: string | undefined;
  /** A run of that scheduled task: it is in no list either, until the person goes on with it. */
  run?: { task: string } | undefined;
};

/** Whether it is a chat of its own, and not only a question beside another. */
export const isFullChat = ({ parentSessionId, full }: Pick<Session, "parentSessionId" | "full">): boolean =>
  parentSessionId === undefined || full === true;

/** The id of the tab in which a chat is beside another. */
export const chatTabId = (sessionId: string): string => `chat-${sessionId}`;

/** What a session waits for, short enough for a list: of several questions the oldest. All of it is in its log. */
export type Asking = {
  requestId: string;
  at: number;
  /** The command, what a tool would do, or the question. A long one is cut. */
  text: string;
  /**
   * `text` is a command, all of it, so it can be answered from a list: with these options of the request. Anything else
   * is to be looked at first, such as a change to a file. `always`: for all runs of its scheduled task.
   */
  command?: { allow: string; reject: string; always?: string | undefined } | undefined;
};

/**
 * How a question ended. `cancelled`: nobody answered, the turn ended first. `given`: a secret was, and whether it is
 * where it belongs. `ended`: the command the person was asked to run is over, which says nothing of how it went.
 */
export type Given =
  | Answer
  | { kind: "cancelled" }
  | { kind: "given"; done: boolean }
  | { kind: "handed_back"; done: true; ended: true; note?: undefined };

/** What only the person can do, by hand: type a password, sign in, answer a prompt of the system. */
export type Takeover = {
  task: string;
  /** Why the agent cannot go on without it. */
  reason: string;
  /** What is so when it is done. */
  until: string;
  /**
   * The tab where they do it. Without one it is on the screen of the session's computer. `command`: it stands behind the
   * prompt there, and `session/run` starts it.
   */
  terminal?: { tabId: string; title: string; command?: string | undefined } | undefined;
  /** The same, of a web page. `site`: where that was when the agent asked. */
  web?: { tabId: string; site: string } | undefined;
  /** The node sees by itself when it is done. The person can say so all the same. */
  sees?: true | undefined;
  /** They sign in to this MCP server of the session's computer. The node says itself when that is done. */
  server?: string | undefined;
};
/** The tab where that is done. Undefined: on the screen, or it is a sign-in to a server. */
export const tabOfTakeover = ({ terminal, web }: Takeover): string | undefined => (terminal ?? web)?.tabId;
/** Whether that is done on the screen of the session's computer, which is the person's until then. */
export const isOnScreen = (takeover: Takeover): boolean =>
  tabOfTakeover(takeover) === undefined && takeover.server === undefined;

/** A password or a key the agent needs and does not get to see: the person gives it, and the node puts it in its place. */
export type SecretAsk = {
  /** What it is, in the agent's words. */
  what: string;
  /** Why the agent needs it. */
  reason: string;
  place: SecretPlace;
};

/** The one place a secret goes to. It is settled before the person is asked, and looked up by the node where it can be. */
export type SecretPlace =
  /** A terminal where something waits for it. `asks`: the last lines there. */
  | { kind: "terminal"; tabId: string; title: string; asks: string }
  /**
   * What this command needs, which starts in a new terminal once the person has given it. `variable`: it has it in this
   * one of its environment. Else it asks for it.
   */
  | { kind: "command"; command: string; variable?: string | undefined }
  /** A field on the screen of the session's computer, which hides what is in it. */
  | { kind: "field"; app: string; window: string; field: string }
  /**
   * A line of a file of settings, such as `.env`. `path`: from the session's folder. The agent can read that file,
   * so a node asks for none since 165: an older one does, and a log may have it.
   */
  | { kind: "file"; path: string; name: string };

/** A session the agent has from elsewhere, such as its own program in a terminal. */
export type PastSession = { id: string; title: string; cwd: string; updatedAt: number };

/** One that the agent knows after a slash. A long description is cut. `isSkill`: only some agents say it. */
export type Command = { name: string; description: string; isSkill?: true | undefined };

/** What a session is like now, for the page that shows it. It is replaced, not logged. */
export type SessionState = {
  /** The agent is on its way, and says what it can be set to once it is here. */
  starting: boolean;
  /** The agent's own settings: model, mode, effort. */
  config: SessionConfigOption[];
  commands: Command[];
  usage: { used: number; size: number } | null;
  /**
   * Prompts written while it works. The agent reads them after the tools it runs now, or after this turn when it runs
   * none; its commands wait for the end of the turn in any case. `stays`: the person has stopped the turn it waited for,
   * so it goes only once they say so or write something else.
   */
  queue: { id: string; content: ContentBlock[]; stays?: true }[];
  /** Prompts that are sent at a time the person chose, the next first. Undefined in a terminal, as the next ones. */
  later?: LaterPrompt[] | undefined;
  /**
   * After a turn that reached the limit: when the session goes on by itself, if the person said so (`session/go_on`).
   * Null: it does not.
   */
  goesOnAt?: number | null | undefined;
  /** What the agent works towards by itself, turn after turn, until it is reached. */
  goal?: Goal | null | undefined;
  /** What the person may want to ask next, as the agent thinks. Gone with the next prompt. */
  suggestion?: string | null | undefined;
  /** When the agent goes on by itself, as it has planned with `/loop`: the next first. */
  wakes?: Wake[] | undefined;
  /** Its agent can work in more folders than one: `Session.folders`. */
  takesFolders?: boolean | undefined;
  /** What the agent does in the background, as far as it tells: it goes on after the turn. */
  tasks: BackgroundTask[];
  /**
   * Those that are over: until the person's next prompt, and those that failed also until they have looked at them.
   */
  endedTasks?: EndedTask[] | undefined;
  /** What Apps want the agent to know. It goes with the next prompt. */
  notes: AppNote[];
  /**
   * The Apps for which the agent still writes what they are to show: `input` is as far as that has come. The log has each
   * once it is written, with the same id. Undefined from a node before 111.
   */
  appsComing?: AppCall[] | undefined;
  /** What the person always allows here. Undefined: this computer does not say it yet. */
  allowed?: Allowed[] | undefined;
  /** The agent does not get through to its model, and tries again by itself. */
  retrying?: "connection" | "service" | null | undefined;
  /** Only of a session that is a terminal. It is opened as one in a tab is, with this id. */
  terminal?: MainTerminal;
  bench: Bench;
  /** The tab with what the agent uses in this turn, such as a screen or a simulator. */
  atWork?: string | null | undefined;
  /** Another program works in it, such as the agent's own in a terminal. What the person sends waits until that rests. */
  worksElsewhere?: boolean | undefined;
  /** How its project comes here, or to the computer that it is to go on at. Once that is over the log has it. */
  setup?: Setup | null | undefined;
};

/** What the person allowed with "Always in this chat", until they take it back (`session/disallow`). */
export type Allowed = {
  id: string;
  /** What may be done without a question: "Use example.com". Of an App it is the name of the tool. */
  title: string;
  /**
   * Who has it is the agent, but for an `app`. `computer`: something on the screen of this one or another, or with
   * `server` what an MCP server on another one does.
   */
  about: "app" | "site" | "chat" | "computer";
  /** Of a site: its host. */
  site?: string | undefined;
  /** That site in the person's own browser, where they are signed in. */
  isYours?: boolean | undefined;
  /** The `serverKey` of that server, or of the App's. */
  server?: string | undefined;
};

/** `paused`: also one that was stopped, and goes on with the next prompt. `limited`: it has used up what it may. */
export type Goal = {
  objective: string;
  status: "active" | "paused" | "blocked" | "limited";
  canPause?: true | undefined;
  /** What went into it, if the agent counts, as of the last change. */
  seconds?: number | undefined;
  tokens?: number | undefined;
};

/** `what`: why, or what it is to do then. The agent may be a few minutes late. */
export type Wake = { at: number; what: string; repeats?: true | undefined };

/** `at`: when it is sent, or once the computer is back if it was away then. */
export type LaterPrompt = { id: string; content: ContentBlock[]; at: number };

/** `ended`: as of a terminal in a tab. */
export type MainTerminal = { id: string; ended: boolean };

export type BackgroundTask = {
  id: string;
  title: string;
  /** `server`: one that listens on a port and that the agent has left running, of which it says nothing itself. */
  kind: "command" | "agent" | "server" | "other";
  canStop: boolean;
  /** Of a server, or of a command that listens: the lowest port, on the computer of the chat. */
  port?: number | undefined;
  /** When it began, if the agent says so. */
  startedAt?: number | undefined;
  /** Only of a workflow: how it goes. */
  workflow?: Workflow | undefined;
  /** What an agent has used so far: tokens, and calls of tools. No node says it before 145. */
  used?: { tokens: number; tools: number } | undefined;
};

/**
 * More of a task, or of one agent of a workflow, than is told all the time: only asked for while somebody looks at it.
 * Each part only when the agent says it.
 */
export type TaskDetail = {
  /** A command: what runs. */
  command?: string | undefined;
  /** The last lines it has printed. */
  output?: string | undefined;
  /** An agent: what kind it is, and with which model it works. */
  type?: string | undefined;
  model?: string | undefined;
  /** What it was asked, and what it answered: of an agent of a workflow only how each begins. */
  asked?: string | undefined;
  answer?: string | undefined;
  /** What it does now, or did last. */
  now?: string | undefined;
  /** The tool call that started an agent task, to open its tab with. Since `SUBAGENT_TABS_SINCE`. */
  call?: string | undefined;
};

/**
 * What one subagent says and does, as far as there is of it, as `session/subagent` answers. `events`: the main talk of
 * its tab. What is its own has no parent there, what a deeper one does has one. Their `seq` rise and are the same each
 * time, so that parts can be put together. Cursors are opaque.
 */
export type SubagentTalk = {
  events: SessionEvent[];
  /** As `after`: only what came since. */
  next?: string | undefined;
  /** As `before`: the part before. Absent at the beginning. */
  earlier?: string | undefined;
  /** What the page has is of no use any more: these events are all it is to keep. */
  anew?: true | undefined;
  state: "running" | "completed" | "failed" | "stopped";
  startedAt?: number | undefined;
  endedAt?: number | undefined;
  /** What kind of agent it is, and with which model it works. */
  type?: string | undefined;
  model?: string | undefined;
  /** What it was asked. */
  asked?: string | undefined;
  used?: { tokens: number; tools: number } | undefined;
  /** The id for `session/stop_task`, when it can be stopped. */
  task?: string | undefined;
};

export type EndedTask = BackgroundTask & {
  endedAt: number;
  how: "completed" | "failed" | "stopped";
  /** Of one that failed: the person has looked at it. */
  seen?: boolean | undefined;
};

/**
 * A script of the agent that starts many agents beside the conversation, phase after phase. While it runs, how it goes is
 * with its task. The log has how it began and how it ended, with the call that started it: as `_meta.veynode.workflow`.
 */
export type Workflow = {
  toolCallId: string;
  title: string;
  status: "running" | "completed" | "failed" | "stopped";
  startedAt: number;
  endedAt?: number | undefined;
  /** What all its agents used. */
  tokens: number;
  /** All that it says it has, from the beginning. A workflow does without them too. */
  phases: { id: number; title: string }[];
  agents: WorkflowAgent[];
};

export type WorkflowAgent = {
  id: number;
  label: string;
  state: "waiting" | "running" | "done" | "failed";
  /** The id of its phase. */
  phase?: number | undefined;
  /** How long it took, in ms. */
  took?: number | undefined;
  /** What it does now, or why it failed. */
  says?: string | undefined;
  /** What it has used so far. No node says it before 145. */
  tokens?: number | undefined;
  tools?: number | undefined;
};

/** The tabs beside a session's conversation, the same on every device. Which one is in front is each page's own. */
export type Bench = {
  tabs: BenchTab[];
  /** A tab was closed a moment ago and can come back. */
  canReopen: boolean;
  /** Commands that wait for the person to sign in on a page, by the terminal they run in. */
  signIns?: TerminalSignIn[] | undefined;
  /** Only on the way to a page: see `setNewerApart`. */
  newer?: { at: number; tab: BenchTab }[] | undefined;
};

/** `terminal`: the id of its tab, or of `SessionState.terminal`. `code`: to be written on the page. */
export type TerminalSignIn = { terminal: string; url: string; code?: string | undefined };

/**
 * `byAgent`: the agent has opened it, so it may be closed by itself. `seen`: the person has looked at it since, and it
 * stays until the chat has rested for a day.
 */
export type BenchTab = AnyTab & { byAgent?: true | undefined; seen?: true | undefined };

type AnyTab =
  /** Empty: the person has yet to say what it shall be. */
  | { id: string; kind: "blank" }
  /** Where the session works, what it can use and what it made. */
  | { id: string; kind: "details" }
  /** The plan the agent asks to go ahead with, to be read beside the chat. */
  | { id: string; kind: "plan" }
  /**
   * What one subagent does, to be followed beside the chat (`session/subagent`). `call`: the tool call that started it, or
   * that started the workflow, and then `agent` is the number of the agent in it (`WorkflowAgent.id`). `chat`: the other
   * chat of the session that the call is in, a side chat or a `full` one in a tab.
   */
  | { id: string; kind: "subagent"; call: string; agent?: number | undefined; title: string; chat?: string | undefined }
  /** What is in the session's folder. */
  | { id: string; kind: "files" }
  /**
   * A folder anywhere on one of the person's computers. `of`: what the others of the account know that one by. Undefined:
   * the computer the tab is on. Since `BROWSES_SINCE`.
   */
  | { id: string; kind: "disk"; path: string; of?: string | undefined }
  /** The screen of the session's computer. */
  | { id: string; kind: "desktop" }
  /**
   * The screen of another computer, which only the page connects to. `of`: the id of that one's Global, by which every
   * page finds it. `name`: what it was called, for when it is away.
   */
  | { id: string; kind: "screen"; of: string; name: string }
  /**
   * A terminal of its agent's own on another computer, which only the page connects to. `of` and `name`: as above.
   * `device`: the id of that computer. `terminal`: the tab there, in its Global. What runs in it ends with this tab, which
   * does not come back. `chat`: as below.
   */
  | {
      id: string;
      kind: "far_terminal";
      of: string;
      device: string;
      name: string;
      terminal: string;
      title: string;
      chat?: string;
    }
  /**
   * A terminal or a web page of the person's own on another computer, which only the page connects to. `of` and `name`: as
   * above. `tab`: the one there, in its Global, which says what it is called. The page closes that one with this one.
   */
  | { id: string; kind: "far"; of: string; name: string; is: "terminal" | "web"; tab: string }
  /**
   * `path`: from the root of that computer. `brought`: from a session that may read it, so this one may too. `preview`:
   * the next file that is only looked at takes its place.
   */
  | { id: string; kind: "file"; path: string; brought?: true; preview?: true | undefined }
  /**
   * A web page in a browser of the session's computer. `url`: empty until the person says one. `title` and `icon`: the
   * page's own. `signIn`: the person signs in to that MCP server there, see `server/sign_in_tab`. `engine`: it is in this
   * browser of the person's own (`YOURS_ENGINE`), whichever shows the others.
   */
  | {
      id: string;
      kind: "web";
      url: string;
      title?: string | undefined;
      icon?: PageIcon | undefined;
      signIn?: TabSignIn | undefined;
      engine?: string | undefined;
    }
  /** One of the Apps that come with Veynode. Its id is its name. */
  | { id: string; kind: "own"; app: OwnApp }
  /** `server`: as in `AppCall`. `chat`: the one that brought it, where that is a `full` one in a tab of this session. */
  | { id: string; kind: "app"; appId: string; title: string; server: string; chat?: string | undefined }
  /** `sessionId`: the chat in it, a session with this one as its parent. */
  | { id: string; kind: "chat"; title: string; sessionId: string }
  /**
   * `ended`: its shell ended as soon as it had started. Another starts when the person asks for it. `cwd`: its folder,
   * if that is not the one of the session. `runs`: it is the agent's own. It has no shell: what the agent runs there ends
   * when it does, or with the tab, which does not come back. `chat`: that agent is the one of this chat on another
   * computer.
   */
  | {
      id: string;
      kind: "terminal";
      title: string;
      ended: boolean;
      cwd?: string | undefined;
      runs?: true | undefined;
      chat?: string | undefined;
    };

/** Whether it can go to another session, or to Global. The other kinds are about the session they are beside. */
export const canMove = ({ kind }: BenchTab): boolean =>
  kind === "app" ||
  kind === "web" ||
  kind === "terminal" ||
  kind === "file" ||
  kind === "disk" ||
  kind === "desktop" ||
  kind === "screen";

/**
 * Whether it can go there now. A sign-in stays where no agent is, which would have the tab beside its session, and the
 * terminal of an agent with that one.
 */
export const canSend = (tab: BenchTab): boolean =>
  canMove(tab) &&
  !(tab.kind === "web" && tab.signIn) &&
  !(tab.kind === "app" && tab.chat !== undefined) &&
  !(tab.kind === "terminal" && tab.runs);

/** `over`: it came to nothing, or another one took its place. There is no page any more then, nor once it is done. */
export type TabSignIn = { server: string; is: "going" | "done" | "over" };

/** Whether something goes on in it, or may, while nobody looks. The other kinds only show what is there. */
export const canRun = ({ kind }: BenchTab): boolean =>
  kind !== "blank" &&
  kind !== "details" &&
  kind !== "subagent" &&
  kind !== "files" &&
  kind !== "file" &&
  kind !== "disk" &&
  // What goes on is in the tab on its computer, which counts there.
  kind !== "far";

/**
 * What runs beside a chat, for the pages that do not have it open: what its agent does in the background, and the tabs
 * that `canRun`. A workflow is without its agents and phases, and a web page without its icon: both would be told often.
 */
export type Running = { sessionId: string; tasks: BackgroundTask[]; tabs: BenchTab[] };

/**
 * What the page Tabs has of this computer: the tabs that belong to no chat. In the code they are Global, as each chat has
 * tabs too. They are the bench of a session that is in no list and has nothing else, so what is asked about a tab is
 * asked with its id.
 */
export type GlobalTabs = { session: Session; bench: Bench };

/** What an agent's context is filled with, as far as the agent tells. */
export type ContextReport = {
  used: number;
  /** What it can hold before it is compacted. */
  size: number;
  parts: ContextPart[];
};

export type ContextPart = {
  /** In the agent's words. */
  name: string;
  tokens: number;
  /** `buffer` is kept free to compact in. */
  kind: "used" | "buffer" | "free";
  /** What is in it, the largest first: the files, skills or agents by name. */
  items: { name: string; tokens: number }[];
};

/** One limit of the account an agent runs on, such as that of a week. It has a percentage or an amount. */
export type QuotaLimit = {
  /** In the agent's words. */
  name: string;
  /** How much of it is used. It can be above 100. */
  percent?: number;
  /** `unit`: a currency, such as "USD", or another word, such as "credits". */
  amount?: { value: number; is: "left" | "used"; unit?: string };
  resetsAt?: number;
  /** Nothing is left of it. */
  reached?: true;
};

/**
 * One entry of a session's log, which is its history: whoever has the entries up to `seq` asks only for
 * those after it. ACP's updates are in it unchanged. The rest is what ACP says in requests and responses,
 * which a log would not have otherwise: the prompt, what the agent asked, the answer, the end of the turn.
 * `until`: what the agent said in pieces, as one entry on its way to a page. It is all of them up to this one.
 */
export type SessionEvent = { seq: number; until?: number; at: number } & SessionEntry;

/**
 * Part of a log that can be put together by itself: no entry after it is about something in it, and none in it about
 * something before it. `earlier`: there is more before it.
 */
export type LogPart = {
  events: SessionEvent[];
  earlier?: Earlier | undefined;
  /** Only for a windowed open. The entries from `from` up to but not including `until` are omitted. */
  gap?: { from: Earlier; until: Earlier } | undefined;
};
/** The same after what a page has. `later`: there is more after it, which begins with that. */
export type LaterPart = { events: SessionEvent[]; later?: Earlier | undefined };

/** What a page has to know of what is before the part that it has. */
export type Earlier = {
  /** The entry that the part begins with, and when that was. */
  seq: number;
  at: number;
  /** It begins within a turn. */
  running: boolean;
  /** When the person wrote last before it. */
  promptAt?: number | undefined;
  /** The Apps shown before it: the title of each and the `serverKey` of its server. */
  apps?: [title: string, server: string][] | undefined;
};

export type SessionEntry =
  /**
   * `apps`: whose notes went with it, by title, and `appTexts`: the `text` of each `AppNote`, in the same order.
   * `waited`: it was in the queue before. `again`: the turn that failed goes on (`session/retry`), and the person wrote
   * nothing. `id`: the one it was sent with (`session/prompt`).
   */
  | {
      type: "prompt";
      id?: string | undefined;
      content: ContentBlock[];
      apps?: string[];
      appTexts?: string[];
      waited?: true;
      again?: true;
    }
  | { type: "update"; update: SessionUpdate }
  | { type: "permission"; requestId: string; toolCall: ToolCallUpdate; options: PermissionOption[] }
  | {
      type: "question";
      requestId: string;
      toolCallId?: string | undefined;
      message: string;
      schema: ElicitationSchema;
    }
  /** What the person says of it is an answer, and then a prompt: the agent has no turn that waits for it. */
  | { type: "takeover"; requestId: string; takeover: Takeover }
  /** What the person gives is in no entry: the answer only says that they did. It waits beyond the turn, too. */
  | { type: "secret"; requestId: string; secret: SecretAsk }
  /** From here on it is this agent that works. `name`: what it is called. */
  | { type: "agent"; agent: string; name: string }
  | { type: "answer"; requestId: string; answer: Given }
  /** From here on that is allowed without a question, until it is taken back. */
  | { type: "allow"; allowed: Allowed }
  | { type: "disallow"; id: string }
  /** A tool that brings an App was called, and what it returned: null when the call was stopped or failed. */
  | { type: "app"; app: AppCall }
  | { type: "app_result"; appId: string; result: AppResult | null }
  | { type: "turn_end"; stopReason: StopReason }
  /**
   * All before this was said in another chat (`session/branch`). `title`: what that was called then. `computer`: it was
   * on that one, and has come from there (`session/move`). `left`: what did not come along, such as files with keys.
   */
  | { type: "branch"; sessionId: string; title: string; computer?: string | undefined; left?: string[] | undefined }
  /** It goes on as that chat on another computer. `changed`: its folder has changed here while it was on its way. */
  | { type: "moved"; sessionId: string; title: string; computer: string; changed?: true | undefined }
  /** Its project has come from another computer. */
  | { type: "setup"; setup: Setup }
  /** The turn failed. `message` is all that a log from before there was the `failure` has. */
  | { type: "error"; message: string; failure?: Failure };

/** Why a turn ended before its work was done. */
export type Failure = {
  /**
   * `limit`: what the account may use is used up. `busy`: too much was asked at once. `service`: the model's side has a
   * problem. `connection`: nothing gets there. `full`: the chat has no room left. `request`: this is not accepted, however
   * often it is asked. `stopped`: the agent's program ended. `restarted`: the node did.
   */
  kind:
    | "limit"
    | "busy"
    | "service"
    | "connection"
    | "sign_in"
    | "full"
    | "request"
    | "stopped"
    | "restarted"
    | "other";
  /** What the agent is called. */
  agent: string;
  /** What it says of it itself. */
  words?: string | undefined;
  /** What the person can do about it. */
  advice?: string | undefined;
  /** Nobody is signed in, or the model needs it, and `agent/sign_in` can change that. */
  canSignIn?: true | undefined;
  /** The person gave the agent a key: that may be a wrong one. */
  hasKey?: true | undefined;
  /** The same, but for the agent with this id a terminal beside the chat does it (`bench/open`). */
  signsInTo?: string | undefined;
  /** When there is more of what is used up. */
  resetsAt?: number | undefined;
};

/**
 * Whether a step goes on after the turn it began in: what an App in the conversation does, and the question whether an
 * MCP server is to be added. Every other one is over with its turn.
 */
export function outlivesTurn({ _meta }: ToolCallUpdate): boolean {
  const { app, server } = (_meta?.veynode ?? {}) as { app?: unknown; server?: unknown };
  return app !== undefined || server !== undefined;
}
