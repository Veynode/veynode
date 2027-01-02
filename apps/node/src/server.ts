import {
  BROWSES_SINCE,
  GATEWAY_BEFORE,
  type Bench,
  InvalidRequest,
  engineOf,
  isLocalAddress,
  leaveOutIcons,
  setNewerApart,
  LOCKED,
  type Method,
  type NodeMessage,
  type Notice,
  type ComputerPermission,
  type Params,
  type ComputerForm,
  type MacModel,
  distinctNames,
  parseRequest,
  OLDEST_PROTOCOL,
  PROTOCOL_VERSION,
  readFrame,
  type Results,
  type SyncSince,
  SETS_UP_SINCE,
  type Setup,
  sandboxResponse,
  sandboxUrl,
  isOnScreen,
  tabOfTakeover,
  serverKey,
  serverOfKey,
} from "@veynode/protocol";
import { homedir } from "node:os";
import { AccountClient, type Stream } from "@veynode/link";

import { Awake, type Hold } from "./acp/awake";
import { Drafts } from "./acp/drafts";
import type { AgentKeeper } from "./acp/agent-keeper";
import { agentsEnded } from "./acp/ending";
import { Following } from "./acp/following";
import { History } from "./acp/history";
import { IdleAgents, memoryLimit, mostIdle } from "./acp/idle-agents";
import type { KnownAgents } from "./acp/known-agents";
import { LiveLog } from "./acp/live-log";
import { toldState } from "./acp/session-state";
import { withoutPictures } from "./acp/pictures";
import { lastMessage } from "./acp/last-words";
import { RunningBoard } from "./acp/running";
import { isNothing, Scheduled } from "./acp/scheduled";
import type { AgentSession } from "./acp/session";
import { Syncing } from "./acp/syncing";
import { Sessions } from "./acp/sessions";
import { InstalledApps } from "./bench/apps";
import { CommandsForOthers } from "./bench/commands-for-others";
import type { Desk } from "./bench/desk";
import type { Desktop } from "./bench/desktop";
import { hasDesktop } from "./bench/displays";
import { openSoundSettings } from "./bench/microphone-driver";
import type { TerminalClient } from "./bench/terminal-client";
import type { WebPages } from "./bench/web/pages";
import { Computer } from "./mcp/computer";
import { type AccessHolder, missingFor, openPermissions, type PermissionHolder } from "./mcp/computer-permissions";
import type { McpConfigStore } from "./mcp/config";
import { installedEditors, openInEditor } from "./bench/editors";
import { McpEntry } from "./mcp/entry";
import { ForOthers } from "./mcp/for-others";
import { Marketplace } from "./mcp/marketplace";
import { Screens } from "./mcp/screens";
import { ServersForOthers } from "./mcp/servers-for-others";
import { FrontWindow } from "./mcp/front-window";
import { McpServers, type OwnPrograms } from "./mcp/servers";
import { SignInTabs } from "./mcp/sign-in-tabs";
import { plainPath, responsibleProgram, toAllow } from "./programs";
import { agentAnswers } from "./server/answers/agents";
import { type Answers, done } from "./server/answers/answer";
import { FileAnswers } from "./server/answers/files";
import { screenAnswers } from "./server/answers/screens";
import { sessionAnswers } from "./server/answers/sessions";
import { type Browser, send, type Socket, SYSTEM } from "./server/socket";
import { isDeed, isPageAsked } from "./server/deeds";
import { type Copy, Copying } from "./server/copying";
import { Devices, type DevicesOptions, thisComputer } from "./server/devices";
import { dial } from "./server/dial";
import { giveLocalhost, Localhosts } from "./server/localhosts";
import { fromComputer, Notices } from "./server/notices";
import { type NoticeProgram, SystemNotices } from "./server/system-notices";
import { isPushService, MOST_PUSHED, Outbox, pushed } from "./server/push";
import { GivingProjects } from "./server/giving-projects";
import { Moving } from "./server/moving";
import { type Machine, SettingUp } from "./server/setting-up";
import { Others } from "./server/others";
import { RelayLine } from "./server/relay-line";
import { ToldSessions } from "./server/told-sessions";
import { Tray } from "./server/tray";
import { type Updater, Updates } from "./server/updates";
import { webApp } from "./server/web";
import { windowFor } from "./server/window-for";
import type { AccountStore } from "./store/account-store";
import type { ConfigStore } from "./store/config";
import { EditorThemes } from "./store/editor-themes";
import type { FolderIconStore } from "./store/folder-icons";
import { answerTo, keySaid, linkHeaders } from "./store/link-key";
import type { PushBrowser, PushStore } from "./store/push-store";
import { KeptCopies } from "./store/kept-copies";
import type { ScheduledStore } from "./store/scheduled-store";
import type { SessionStore } from "./store/session-store";
import type { SuggestedApps } from "./store/suggested-apps";

/**
 * `to`: the computer a browser here wants to see. What it says then goes there as it is. `isLocked`: it did not say the
 * key.
 */
type Local = Browser & { to?: string; stream?: Stream | undefined; isLocked: boolean };

/** A prompt may have pictures and files in it: 40 MB as the composer counts, and a third more on the way. */
const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;

const DAY_MS = 86_400_000;
/** How long ago a session of an agent may have been used to be among the chats. */
const SYNCED_MS: Record<SyncSince, number> = { week: 7 * DAY_MS, month: 30 * DAY_MS, all: Infinity };

export type ServerOptions = {
  /** Another home folder, room and Git than those of this computer, in a test. */
  machine?: Partial<Machine> | undefined;
  port: number;
  /** The pages that may connect. Whoever connects can run programs here, so there is no "any". */
  origins: string[];
  /** What a page has to know besides: see store/link-key.ts. Empty in development, when it need not. */
  key: string;
  /** The person has told it to end, in a way that is no signal: see main/background.ts. `goesOn`: see `stop`. */
  readonly onStop?: (goesOn: boolean) => void;
  /** The folder with the web app. In development it comes from Vite. */
  client?: string | undefined;
  agents: KnownAgents;
  store: SessionStore;
  folderIcons: FolderIconStore;
  pushes: PushStore;
  /** Only a Mac has it. */
  noticeProgram?: NoticeProgram | undefined;
  scheduled: ScheduledStore;
  mcpServers: McpConfigStore;
  ownPrograms: OwnPrograms;
  terminals: TerminalClient;
  /** Undefined: the agents end with this node. */
  keeper?: AgentKeeper | undefined;
  desktop: Desktop;
  /** The program that knows the apps of a Mac and hears its Command keys. */
  macApps?: string | undefined;
  /** The program that hears the keys which send a window to a chat. */
  windowKeys?: string | undefined;
  /** What draws Veynode beside the clock of Windows. `openPage`: in the browser, while there is no window to open. */
  tray?: { command: string[]; openPage: () => void } | undefined;
  /** How agent-desktop is started, where it can take pictures of windows. */
  hands?: string[] | undefined;
  /** The web pages in the tabs, and the window of `vn desktop` with this address in it. */
  web: WebPages;
  /** The program agent-desktop, by which agents use the apps of this computer. */
  agentDesktop?: string | undefined;
  /** For how many ms the person has pressed and typed nothing on this computer. */
  rested?: (() => number) | undefined;
  desk?: Desk | undefined;
  /** What macOS gives its permissions to, and starts that one. */
  holder?: PermissionHolder | undefined;
  /** The one it gives all others to, for the node, the agents and the terminals. */
  access?: AccessHolder | undefined;
  /** Holds off this computer's sleep, when `config.preventSleep` says so. Undefined: nothing here can. */
  holdOffSleep?: Hold | undefined;
  /** What kind of computer this is. */
  form?: ComputerForm | undefined;
  /** Specific Apple Mac hardware model, when detected. */
  macModel?: MacModel | undefined;
  /** Irreversible local hash of this computer's stable OS machine ID. */
  machineHash?: string | undefined;
  account: AccountStore;
  /** The address of the gateway for whoever names none. */
  gateway: string;
  /** The folders whose sessions are no chats of the person's. Without it those for what is there for a while only. */
  passing?: string[] | undefined;
  config: ConfigStore;
  suggested: SuggestedApps;
  /** Where the other computers in the local network connect. */
  peers: Pick<DevicesOptions, "port" | "addresses" | "dial">;
  /** Where else on this computer something of Veynode's listens, which no other computer may get at as if it were here. */
  ownPorts?: (() => number[]) | undefined;
  /** Undefined in development: there is nothing to put another version in the place of. */
  updater?: Updater | undefined;
};

/**
 * Which account a computer is signed in to is decided there, and a page of another device has the account by itself. And
 * a sign-in to an MCP server comes back to an address that only a browser on this computer reaches. The window opens on
 * the screen here.
 */
const ONLY_HERE = /^(account|window)\/|^server\/sign_in$|^disk\/drag_/;

/** This often the gateway hears that this computer is there. It connects none that did not say so for a day. */
const CONFIRM_MS = 12 * 3600_000;
/** How often it is looked for servers that agents have left listening. */
const SERVERS_MS = 10_000;

/** No update by itself this shortly before a prompt that the person chose a time for. */
const DUE_MS = 15 * 60_000;

/** What comes just before or after the answer to one of these belongs to it. */
const IN_ORDER = /^session\/(open|later)$/;
/** These send bytes just before their answer. To another computer both go together, so that the rest may overtake them. */
const WITH_BYTES = /^(file\/part|disk\/piece|session\/picture)$/;
const LONG = 32 * 1024;
/** So much of what came of a scheduled task its page shows. The chat has all of it. */
const MOST_READ = 50_000;

/** Each MCP server's Apps run on a host name of their own, which leads to this computer: so their origin is not Veynode's. */
const APP_HOST = /^app-[0-9a-f]{16}\.localhost$/;
const appHost = (server: string) =>
  `app-${new Bun.CryptoHasher("sha256").update(server).digest("hex").slice(0, 16)}.localhost`;

/**
 * Serves this computer to the browsers on it, on the loopback address only. Those on the person's other devices come by
 * another way: see server/devices.ts.
 */
export function serve(options: ServerOptions) {
  const {
    port,
    origins,
    key,
    client,
    onStop,
    agents,
    store,
    folderIcons,
    pushes,
    mcpServers,
    ownPrograms,
    desktop,
    config,
  } = options;
  const sockets = new Set<Socket>();
  const toAll = (message: NodeMessage) => sockets.forEach((socket) => send(socket, message));
  const isOpen = (sessionId: string) => (socket: Socket) => socket.data.open.has(sessionId);
  /** Whoever wants its log now: see `session/pause`. */
  const follows =
    (sessionId: string) =>
    ({ data }: Socket) =>
      data.open.has(sessionId) && !data.paused.has(sessionId);
  const toOpen = (sessionId: string, message: NodeMessage) =>
    [...sockets].filter(isOpen(sessionId)).forEach((socket) => send(socket, message));

  const benchFor = ({ data: { icons } }: Socket, bench: Bench) => {
    const told = setNewerApart(bench);
    return icons ? leaveOutIcons(told, icons) : told;
  };

  const servers = new McpServers(mcpServers, config, ownPrograms);
  const marketplace = new Marketplace();
  const themes = new EditorThemes(store.home);
  servers.onChange((which) =>
    toAll(
      which === "own"
        ? { event: "own_apps", ownApps: servers.ownStates() }
        : { event: "servers", servers: servers.list() },
    ),
  );

  agents.onChange(() => toAll({ event: "agents", agents: agents.installed(), removedAgents: agents.removed() }));

  /** Why agents have to leave the screens alone now. `acts`: one that wants to do more than look. */
  const held = (acts: boolean) => {
    if (desktop.isControlled) return "The person has taken over the screen";
    const theirs = sessions.list().find(({ takeover }) => takeover && isOnScreen(takeover));
    if (theirs)
      return `The person has the screen for what the chat “${theirs.title}” asked of them, until they press Done or write there`;
    // Else an agent could press the answer itself.
    if (acts && sessions.isAsking((id) => [...sockets].some(isOpen(id))))
      return "A question in Veynode waits for the person's answer";
    return undefined;
  };
  const onAllowed = (sessionId: string) => sessions.find(sessionId)?.tellAllowed();
  const { holder } = options;
  const system = holder && {
    missing: () => missingFor(holder.program),
    open: (missing: ComputerPermission[]) => openPermissions(missing, holder),
  };
  const computer = new Computer({
    program: options.agentDesktop,
    holder: options.holder?.program,
    system,
    isOn: () => config.get().computerUse,
    held,
    kept: {
      isVeynode: (url) => isVeynode(url),
      closed: () => config.get().web.closedToAgents,
      windowPid: () => options.web.windowPid,
    },
    onChange: (using) => toAll({ event: "computer_use", using }),
    onPlace: () => desktop.follow(),
    onAllowed,
    rested: options.rested,
    desk: options.desk,
  });
  desktop.agentsDisplay = () => computer.display();
  desktop.agentsWindow = (sessionId) => computer.windowOfAgent(sessionId);
  const entry = new McpEntry();
  const awake = new Awake(
    options.holdOffSleep ?? (() => () => {}),
    () => config.get().preventSleep,
    () => pushes.all().length > 0,
  );
  const forOthers = new ForOthers<Socket>({
    computer,
    onStopped: (socket, sessionId) => send(socket, { event: "computer_use_stopped", sessionId }),
    onWork: (sessionId, atWork) => awake.set(sessionId, atWork),
  });
  const serversForOthers = new ServersForOthers<Socket>(servers, (sessionId, atWork) =>
    // Beside what it does there with the screen.
    awake.set(`server ${sessionId}`, atWork),
  );
  const name = () => config.get().name ?? thisComputer();
  const toldSessions = new ToldSessions();
  const others = new Others({
    computers: () => devices.list(),
    open: (id) => devices.open(id, server.port!),
    onStopped: (sessionId) => {
      screens.stop(sessionId);
      // It may be gone meanwhile.
      void cancel(sessionId).catch(() => {});
    },
  });
  const copying = new Copying({
    source: (device) => ({
      walk: (paths) => others.ask(device, BROWSES_SINCE, "disk/walk", { paths }),
      piece: (which) => others.askBytes(device, BROWSES_SINCE, "disk/piece", which),
    }),
    folderOf: (sessionId) => {
      sessions.get(sessionId);
      return store.filesOf(sessionId);
    },
    onChange: (copies) => toAll({ event: "copies", copies }),
    stayAwake: (id, atWork) => awake.set(`copy ${id}`, atWork),
    kept: new KeptCopies(store.home),
  });
  const othersNow = () => others.all(name());
  const localhosts = new Localhosts({
    open: (id) => devices.open(id, server.port!),
    route: (id) => devices.route(id),
    onChange: () => {
      const told: NodeMessage = { event: "localhosts", localhosts: localhosts.list() };
      for (const socket of sockets) if (maySitHere(socket)) send(socket, told);
    },
  });
  /** One of this computer, or of a gateway, which may be open here too. Not one that another computer brought. */
  const maySitHere = ({ data: { remote } }: Socket) => !remote?.port;
  const isOwnPort = async (port: number) =>
    [
      ...[server.port, devices.port, ...localhosts.ports, ...(options.ownPorts?.() ?? [])],
      ...[...options.web.ports, ...screens.ports, ...(await desktop.ports())],
    ].includes(port);
  const apps = new InstalledApps(options.macApps);
  const screens = new Screens({
    own: computer,
    apps: () => apps.known,
    name,
    others: othersNow,
    held,
    browser: options.web.agentBrowser,
    onAllowed,
  });
  const account = new AccountClient({
    kind: "computer",
    gateway: options.gateway,
    name,
    store: {
      now: () => options.account.now(),
      set: (signedIn) => {
        try {
          options.account.set(signedIn);
        } finally {
          // Also when it cannot be written: whoever was removed goes now.
          line.keep(options.account.now());
          pushes.keep(mayHear);
          void devices.changed();
        }
      },
    },
  });
  /** A device that was removed from the account hears nothing more. */
  const mayHear = ({ device }: PushBrowser) => device === undefined || options.account.has(device);
  /** Without a way to the gateway it is done when the line is back. */
  const confirm = () => void account.read().catch(() => {});

  // Before anything of the data is read or written: when another Veynode runs on it, this throws.
  const server = Bun.serve<Local>({
    hostname: "127.0.0.1",
    port,
    fetch(request, bun) {
      const url = new URL(request.url);
      const sandbox = APP_HOST.test(url.hostname) && sandboxResponse(url, origins);
      if (sandbox) return sandbox;
      if (url.pathname === McpEntry.PATH) {
        // A tool may work for long.
        bun.timeout(request, 0);
        return entry.answer(request);
      }
      if (url.pathname === McpServers.SIGNED_IN && request.method === "GET") return servers.signedIn(url.searchParams);
      if (url.pathname !== "/link") {
        // Only by our own names: an App's leads here too, and any web page can have one that does.
        if (client !== undefined && origins.includes(url.origin)) return webApp(client, url.pathname);
        return new Response("Not found", { status: 404 });
      }
      // Any web page can open a socket to this computer. The browser says which one it is, truthfully.
      if (!origins.includes(request.headers.get("origin") ?? "")) return new Response("Forbidden", { status: 403 });
      const to = url.searchParams.get("computer");
      const isLocked = key !== "" && keySaid(request, url) !== key;
      // `vn restart`, and `vn stop` on Windows, where a program can only be killed and not told to end.
      if (request.method === "POST") {
        if (isLocked || key === "" || !onStop) return new Response("Forbidden", { status: 403 });
        setTimeout(() => onStop(url.searchParams.has("again")));
        return new Response(null, { status: 204 });
      }
      const since = url.searchParams.get("since");
      const data: Local = { open: new Map(), paused: new Set(), channels: new Map(), isLocked };
      if (to !== null) data.to = to;
      if (since !== null) data.since = since;
      if (bun.upgrade(request, { data, headers: linkHeaders(request) })) return undefined;
      // It is a WebSocket. Only `runningNode` asks like this.
      return new Response(answerTo(key, url.searchParams.get("nonce") ?? ""), { status: 426 });
    },
    websocket: {
      // Nothing is packed here (`perMessageDeflate`): it does not leave the computer, and Safari ends the connection
      // after a short message that Bun has packed.
      maxPayloadLength: MAX_MESSAGE_BYTES,
      // An answer that is left out would be waited for without end: rather end the connection.
      backpressureLimit: 4 * MAX_MESSAGE_BYTES,
      closeOnBackpressureLimit: true,
      open(socket) {
        const { data } = socket;
        // Not refused before: a browser does not tell its page why there is no connection.
        if (data.isLocked) return socket.close(LOCKED, "Wrong key");
        if (data.to === undefined)
          return void devices.listed.then(() => socket.readyState === WebSocket.OPEN && begin(socket));
        const stream = devices.open(data.to, server.port!, data.since);
        data.stream = stream;
        stream.onMessage = (message) => void socket.send(message);
        // The page tries again by itself.
        stream.onClose = () => socket.close(1013, "That computer is not connected");
      },
      message(socket, message) {
        const { to, stream, isLocked } = socket.data;
        // It may have said something before it was closed.
        if (isLocked) return;
        if (to === undefined) return hear(socket, message);
        stream?.send(message);
      },
      close(socket) {
        const { to, stream } = socket.data;
        if (to === undefined) return end(socket);
        stream?.close();
      },
    },
  });

  /**
   * On whatever name of this computer: an App's leads to a port of these too. The gateway has the app as well, and that
   * of the account may be another one than the usual one.
   */
  const isVeynode = (url: string) => {
    const { port, host } = new URL(url);
    const gateway = options.account.now()?.gateway ?? options.gateway;
    return [`http://localhost:${server.port}`, ...origins, options.gateway, gateway, GATEWAY_BEFORE].some((own) =>
      isLocalAddress(own) ? new URL(own).port === port : URL.canParse(own) && new URL(own).host === host,
    );
  };

  const live = new LiveLog(
    (sessionId, entries, usage) => {
      const there = [...sockets].filter(follows(sessionId));
      if (there.length > 0 && entries.length > 0) {
        const told = withoutPictures(entries, sessions.get(sessionId));
        for (const socket of there) send(socket, { event: "log", sessionId, entries: told });
      }
      if (usage) toOpen(sessionId, { event: "state", sessionId, state: { usage } });
    },
    (sessionId) => sessions.find(sessionId)?.written,
  );
  const systemNotices = new SystemNotices(options.noticeProgram, (notice) => options.web.notify(notice));
  const outbox = new Outbox(pushes);
  // Before the sessions: they may say something as soon as they are read.
  const notices = new Notices({
    pages: () => [...sockets].map(({ data }) => data),
    find: (sessionId) => sessions.find(sessionId)?.session,
    isNothing: ({ id, run }) => {
      const session = sessions.withAgent(id);
      if (session.isForAgent) return true;
      if (run && isNothing(lastMessage(session.events, MOST_READ))) return true;
      const { events } = session;
      const last = events.last(["prompt", "turn_end", "error"]);
      const end = last === undefined ? undefined : events.at(last);
      return end?.type === "turn_end" && end.stopReason === "cancelled";
    },
    tell: sendNotice,
    mark: (sessionId, unseen) => sessions.withAgent(sessionId).setUnseen(unseen),
  });
  /** Those whose words name this computer already. */
  const namesThis = new WeakSet<Notice>();
  const naming = (notice: Notice) => (namesThis.add(notice), notice);
  /** As other devices get it. Set once the account's computers are known: a task may fail before that. */
  let fromHere = (notice: Notice) => notice;
  function sendNotice(notice: Notice, isDone: boolean, isSo?: () => boolean): void {
    const away = fromHere(notice);
    for (const socket of sockets) {
      const { notices: wants } = socket.data;
      if (wants && (wants.done || !isDone)) send(socket, { event: "notice", notice: away });
    }
    const { window } = pushes;
    if (window && (window.done || !isDone))
      systemNotices.show(notice).catch((error: Error) => console.error(`No notification: ${error.message}`));
    for (const browser of pushes.all()) {
      if (!mayHear(browser) || (isDone && !browser.done)) continue;
      // Without a device it is a browser on this computer.
      const text = pushed(browser.device === undefined ? notice : away, browser.push.app);
      if (Buffer.byteLength(text) <= MOST_PUSHED)
        void outbox.send(browser, text, notice.task ?? notice.sessionId, isSo);
    }
  }

  const scheduled = new Scheduled({
    store: options.scheduled,
    begin: (task, run) =>
      task.chat === undefined ? sessions.beginRun(task, run) : sessions.goOnIn(task.chat, task.text, run),
    outcomeOf: (id, run) => {
      if (!sessions.find(id)) return null;
      const chat = sessions.withAgent(id);
      // One of its own has nothing else in it, until the person goes on with it.
      return chat.session.run ? chat.outcome(MOST_READ) : chat.outcomeOf(run, MOST_READ);
    },
    isAtWork: (id, run) => {
      const chat = sessions.find(id) && sessions.withAgent(id);
      return chat !== undefined && (chat.isAtWork || chat.isToSend(run));
    },
    take: (chat) => sessions.takeForTask(chat),
    hasChat: (id) => sessions.find(id) !== undefined,
    drop: (id) => sessions.dropRun(id),
    // No chat says it: there is none.
    onFailed: ({ id, name }, why) => sendNotice({ sessionId: "", title: name, body: why, task: id }, true),
    onChange: () => toAll({ event: "scheduled", scheduled: scheduled.told() }),
  });

  const running = new RunningBoard(
    { all: () => sessions.list().map(({ id }) => sessions.get(id)), find: (id) => sessions.find(id) },
    (now) => toAll({ event: "running", running: now }),
  );
  /** Not before a page is there: the sessions may say something while they are read. Those of Global are in `global`. */
  const lookAtRunning = (sessionId: string) => {
    if (sockets.size > 0 && sessionId !== sessions.global.session.id) running.look(sessionId);
  };

  /** Later than the sessions, which may say something while they are read. */
  let tray: Tray | undefined;
  /** Not there while the sessions are read: it looks at them itself then. */
  let moving: Moving | undefined;
  let settingUp: SettingUp | undefined;
  const sessions = new Sessions(
    {
      agents,
      ...{
        store,
        servers,
        config,
        terminals: options.terminals,
        keeper: options.keeper,
        screens,
        others: othersNow,
        copies: {
          own: {
            home: async () => plainPath(homedir()),
            get: (copy) => copying.begin(copy as Copy),
            copy: async (id) => copying.all.find((one) => one.id === id),
            stop: async (id) => copying.stop(id),
          },
          device: () => options.account.now()?.identity.publicKey,
        },
        entry,
        awake,
        ...{ idle: new IdleAgents(mostIdle(memoryLimit())), scheduled },
      },
      ...{ web: options.web, isVeynode },
      secrets: () => [
        ...options.mcpServers.secrets,
        ...options.account.secrets,
        ...options.pushes.secrets,
        ...agents.secrets,
        ...(options.key ? [options.key] : []),
      ],
      storeApps: async () => (await marketplace.apps()).filter(({ systems }) => !systems || systems.includes(SYSTEM)),
      suggested: options.suggested,
      appear: (sessionId, appearance) => {
        toOpen(sessionId, { event: "appearance", appearance });
        return [...sockets].filter(isOpen(sessionId)).length;
      },
      isTaken: (tabId) => sessions.list().some(({ takeover }) => takeover && tabOfTakeover(takeover) === tabId),
    },
    {
      onSession: (session) => {
        live.flush(session.id);
        toldSessions.touch(session.id);
        toAll({ event: "session", session });
        // With its first prompt it is a chat.
        lookAtRunning(session.id);
        tray?.tell(sessions.list());
        // It may change the session once more.
        notices.hear(session);
        moving?.hear(session);
      },
      onState: (sessionId, state) => {
        const { usage, bench } = state;
        if (usage && Object.keys(state).length === 1) return live.use(sessionId, usage);
        live.flush(sessionId);
        const told = toldState(state);
        for (const socket of [...sockets].filter(isOpen(sessionId))) {
          const now = bench ? { ...told, bench: benchFor(socket, bench) } : told;
          send(socket, { event: "state", sessionId, state: now });
        }
        if (bench || state.tasks) lookAtRunning(sessionId);
        if (state.tasks) moving?.look(sessionId);
        // Every page shows them.
        if (bench && sessionId === sessions.global.session.id)
          for (const socket of sockets) send(socket, { event: "global", bench: benchFor(socket, bench) });
      },
      onEvent: (sessionId, event) => [...sockets].some(follows(sessionId)) && live.add(sessionId, event),
      onCut: (sessionId, seq) => {
        live.forget(sessionId);
        for (const socket of [...sockets].filter(isOpen(sessionId))) send(socket, { event: "log_cut", sessionId, seq });
      },
      onRemoved: (sessionId) => {
        live.forget(sessionId);
        notices.forget(sessionId);
        running.forget(sessionId);
        toldSessions.touch(sessionId);
        toAll({ event: "session_removed", sessionId });
        // Not while the sessions are being read.
        settingUp?.keepFor(new Set(sessions.settingUp().map(({ setup }) => setup)));
      },
    },
  );

  const mover = new Moving({
    ...{ sessions, store: store, name },
    nameOf: (id) => devices.list().find((one) => one.id === id)?.name ?? "that computer",
    device: () => options.account.now()?.identity.publicKey,
    agents: () => agents.installed(),
    // It is made later than this.
    elsewhere: {
      doing: async (chat) => await following.doing(chat),
      catchUp: async (chat) => await following.catchUp(chat),
    },
    ask: (...asked) => others.ask(...asked),
    onSent: (moves) => toAll({ event: "moves", moves }),
    isOnline: (id) => devices.list().some((one) => one.id === id && one.online),
    stayAwake: (id, why) => awake.set(`move ${id}`, why === "works", why === "asks"),
    onGone: (id, taken, computer, changed) =>
      notices.gone(
        id,
        naming({
          ...{ sessionId: taken.id, title: taken.title },
          body: changed
            ? `Goes on at ${computer} now, without what has changed in its folder on ${name()} since.`
            : `Goes on at ${computer} now. You can close ${name()}.`,
        }),
      ),
  });

  const giving = new GivingProjects(store.home, (id, atWork) => awake.set(`gives ${id}`, atWork));
  const setting = new SettingUp({
    home: store.home,
    machine: options.machine,
    nameOf: (id) => devices.list().find((one) => one.id === id)?.name ?? "that computer",
    isOnline: (id) => devices.list().some((one) => one.id === id && one.online),
    ask: (device, method, params) => others.ask(device, SETS_UP_SINCE, method, params),
    piece: (device, piece) => others.askBytes(device, SETS_UP_SINCE, "disk/piece", piece),
    stayAwake: (id, atWork) => awake.set(`setup ${id}`, atWork),
    onChange: (setup) => {
      for (const { chat, setup: id } of sessions.settingUp())
        if (id === setup.id) {
          const was = chat.session.settingUp?.is;
          chat.setUp(setup);
          tellOfSetup(chat, setup, was);
        }
    },
  });
  /** Who has left hears that it is there, unless its agent says something itself then, and what it waits for. */
  function tellOfSetup({ session }: AgentSession, { project, is, why }: Setup, was: string | undefined): void {
    if (was === is || (is !== "failed" && (is !== "done" || session.status !== "idle"))) return;
    const isFixable = why?.kind === "install";
    const body =
      is === "done"
        ? `${project} is ready on ${name()}.`
        : isFixable
          ? `${project} is on ${name()}, but its dependencies could not be installed.`
          : `${project} could not be set up on ${name()}.`;
    notices.came(session.id, naming({ sessionId: session.id, title: session.title || project, body }));
  }

  sessions.adoptRuns((task) => scheduled.find(task) !== undefined);
  scheduled.start();

  const drafts = new Drafts(sessions);
  const history = new History(agents);
  const following = new Following(history, () => {
    const looks = [...sockets].flatMap(({ data }) => [...data.open.keys()].filter((id) => !data.paused.has(id)));
    return sessions.toFollow(new Set(looks));
  });

  const syncing = new Syncing({
    ...{ history, sessions },
    agents: () => agents.programs(),
    isWanted: () => sockets.size > 0 && config.get().syncChats,
    since: () => Date.now() - SYNCED_MS[config.get().syncSince],
    passing: options.passing,
  });

  const devices = new Devices({
    dial,
    ...options.peers,
    store: options.account,
    devices: () => account.devices(),
    name,
    serve: serveRemote,
    hasLines: () => config.get().directLines,
    onChange: () => {
      const told: NodeMessage = { event: "computers", ...devicesNow() };
      for (const socket of sockets) if (!socket.data.remote) send(socket, told);
      localhosts.keep(devices.list().map(({ id }) => id));
      toolsMayChange();
      mover.look();
      setting.look();
    },
    onOff: confirm,
  });
  fromHere = (notice) => {
    const computers = devices.list();
    if (computers.length === 0 || namesThis.has(notice)) return notice;
    const [own] = distinctNames([{ id: devices.here, name: name() }, ...computers]);
    return fromComputer(notice, own!);
  };
  // As it was when the node stopped: one may have ended, or its chat be gone, without the other having heard.
  for (const { chat, setup } of sessions.settingUp()) {
    const { state } = chat;
    const lost = { kind: "other", words: "What was here of it is gone. Start a new chat." } as const;
    const now = setting.get(setup) ?? (state.setup?.is === "done" ? state.setup : undefined);
    if (now ?? state.setup) chat.setUp(now ?? { ...state.setup!, is: "failed", why: lost });
  }
  setting.keepFor(new Set(sessions.settingUp().map(({ setup }) => setup)));
  settingUp = setting;
  setting.start();
  copying.goOn(devices.listed);
  // Not before: it asks which of them are there.
  moving = mover;
  mover.look();
  const devicesNow = () => ({ computers: devices.list(), here: devices.here, controlled: devices.controlled });
  /** Agents have tools for the apps of this computer where they may use it, and can name another one where there is one. */
  const toolsNow = () => `${computer.isOffered} ${devices.list().length > 0}`;
  let toolsWere = toolsNow();
  function toolsMayChange(): void {
    const now = toolsNow();
    if (now === toolsWere) return;
    toolsWere = now;
    sessions.serversChanged();
  }

  const line = new RelayLine({
    onCall: (socket) => devices.take(socket),
    onDirectory: (directory) => {
      const heard = account.hear(directory).then(() => {
        const me = options.account.now()?.identity.publicKey;
        // Signed out from another device, or the gateway has lost it.
        if (me !== undefined && !options.account.has(me)) confirm();
      });
      heard.catch((error: unknown) => console.warn("The devices of the account cannot be kept:", error));
    },
    confirm,
    onUp: (isUp) => {
      void devices.told(isUp);
      // What the network did not let out meanwhile.
      if (isUp) void outbox.again();
    },
  });
  line.keep(options.account.now());
  confirm();
  const confirming = setInterval(confirm, CONFIRM_MS);
  // Only while a page is there: it costs battery.
  const lookForServers = () => {
    if (sockets.size > 0) void sessions.lookForServers().catch((error: unknown) => console.warn(error));
  };
  const lookingForServers = setInterval(lookForServers, SERVERS_MS);

  const pages = options.web;
  const signInTabs = new SignInTabs(servers, sessions.global.bench, {
    hasBrowser: () => engineOf(pages.engines, config.get().web) !== undefined,
    onDropped: (tabId) => pages.gone(tabId),
  });
  pages.begin(
    () => config.get().web,
    () => toAll({ event: "web_engines", webEngines: pages.engines }),
    (tabId) => sessions.hasWebTab(tabId),
    (tabId) => signInTabs.isGoing(tabId),
    (tabId) => sessions.engineOfTab(tabId),
  );

  const shots = new FrontWindow({
    program: options.windowKeys,
    hands: options.hands,
    windowPid: () => pages.windowPid,
    say: (said) => pages.tellWindow(said, "command" in said && said.command === "shot"),
  });
  pages.askWindow = (tabId, url) => {
    const window = windowFor(sockets, (sessionId) => sessions.hasWebTab(tabId, sessionId));
    if (window) send(window, { event: "web_wanted", sessionId: window.data.hosts!, tabId, url });
    return window !== undefined;
  };
  const watchKeys = () => shots.watch(pages.hasWindow && config.get().windowShots);
  pages.onWindow = watchKeys;

  const openOutside = (notice?: Notice) => {
    // It would get Electron first, with nobody to say so.
    if (pages.engines.own.isInstalled) pages.openWindow(notice).catch(console.error);
    else options.tray?.openPage();
  };
  const lookAtTray = () => {
    if (!options.tray || !config.get().trayIcon) {
      tray?.close();
      tray = undefined;
      return;
    }
    tray ??= new Tray(options.tray.command, (pressed) => {
      if (pressed === "quit") onStop?.(false);
      else openOutside(pressed === "new" ? { sessionId: "", title: "", body: "", start: {} } : undefined);
    });
    tray.tell(sessions.list());
  };
  lookAtTray();
  pages.around = config.get.bind(config);
  let { taskbar, folderMenu } = config.get();

  const files = new FileAnswers({
    sessions,
    copying,
    awake,
    giving,
    setting,
    desktop,
    folderIcons,
    access: options.access,
    sockets,
    toAll,
  });
  const commandsForOthers = new CommandsForOthers<Socket>({
    bench: sessions.global.bench,
    terminals: sessions.global.terminals,
    isOpen: () => config.get().remoteCommands,
    onWork: (atWork) => awake.set("commands of others", atWork),
  });
  const callerOf = ({ data: { remote } }: Socket) =>
    devices.list().find(({ id }) => id === remote?.device)?.name ?? "another computer";
  const updates =
    options.updater &&
    new Updates({
      updater: options.updater,
      isAutomatic: () => config.get().autoUpdate,
      interrupted: () => sessions.brokenOff().map(({ id, title }) => ({ sessionId: id, title: title || "New chat" })),
      // The window would close, and come back over what the person does.
      isInUse: () =>
        sessions.isAtWork ||
        pages.hasWindow ||
        desktop.isControlled ||
        computer.using !== null ||
        agents.isAtWork ||
        pages.isInstalling ||
        signInTabs.isGoing() ||
        // The browser would have lost its page.
        localhosts.list().length > 0 ||
        sessions.isDueWithin(DUE_MS) ||
        scheduled.isDueWithin(DUE_MS) ||
        serversForOthers.isAtWork ||
        commandsForOthers.isAtWork ||
        copying.isAtWork ||
        mover.isAtWork ||
        setting.isAtWork ||
        giving.isAtWork ||
        files.isAtWork,
      endsToo: options.updater.endsAll ? async () => sessions.withTerminals(await options.terminals.busy()) : undefined,
      tell: (update) => toAll({ event: "update", update }),
    });
  const updating = () => {
    if (!updates) throw new Error("This Veynode was not installed, but runs from its source");
    return updates;
  };

  let called = name();
  for (const agent of agents.programs()) agent.share?.(() => config.get().syncChats);
  const gitIsAutomatic = () => config.get().autoUpdate && config.get().gitAutoUpdate;
  let wasAutomatic = gitIsAutomatic();
  let { git, syncChats, syncSince, directLines, remoteCommands } = config.get();
  config.onChange(() => {
    if (git && !config.get().git) {
      sessions.dropTab("git");
      servers.endOwn("git");
    }
    // Also for the version that waited until now.
    if (config.get().git && (!git || (!wasAutomatic && gitIsAutomatic()))) servers.startOwn("git");
    wasAutomatic = gitIsAutomatic();
    if (syncChats && !config.get().syncChats) sessions.dropSynced();
    // Those that run have their sessions for themselves, or not.
    if (syncChats !== config.get().syncChats) sessions.sharingChanged();
    if (syncSince !== config.get().syncSince) syncing.again();
    if (remoteCommands && !config.get().remoteCommands) commandsForOthers.endAll();
    ({ git, syncChats, syncSince, remoteCommands } = config.get());
    awake.settle();
    watchKeys();
    lookAtTray();
    if (taskbar !== config.get().taskbar || folderMenu !== config.get().folderMenu) void pages.aroundChanged();
    ({ taskbar, folderMenu } = config.get());
    toAll({ event: "config", config: config.get() });
    // A page hears first that it may.
    if (directLines !== config.get().directLines) devices.linesChanged();
    ({ directLines } = config.get());
    void pages.configChanged();
    // The other devices hear it from the gateway.
    if (name() !== called) confirm();
    called = name();
    toolsMayChange();
  });

  const cancel = async (sessionId: string) => await sessions.withAgent(sessionId).cancel("stop");

  /** What this computer answers, by request. A request without a row, or with another one's answer, is a type error. */
  const answers: Answers = {
    ...agentAnswers({ agents, sessions }),
    ...sessionAnswers({ sessions, drafts, live, notices, following, setting, mover, history }),
    ...screenAnswers({ sessions, desktop, pages, apps, files }),
    ...files.answers,
    "app/open": async (params, { data }) => {
      const { server: its, view } = await sessions.get(params.sessionId).apps.view(params.appId);
      const { html, csp, mayCopy = false, wantsMicrophone = false, isLarge } = view;
      const at = data.remote?.port || server.port;
      // As seen from the computer whose page it is: there the chats of all are on the same host names.
      const { name, of = devices.here } = serverOfKey(its);
      const key = of === (data.remote?.device ?? devices.here) ? name : serverKey(name, of);
      return {
        url: sandboxUrl(`http://${appHost(key)}:${at}`, csp),
        html,
        mayCopy,
        wantsMicrophone,
        ...(isLarge && { isLarge }),
      };
    },
    "app/call": ({ sessionId, appId, tool, arguments: args, ...how }) =>
      sessions.get(sessionId).apps.call(appId, tool, args, how),
    "app/read": (params) => sessions.get(params.sessionId).apps.read(params.appId, params.uri),
    "app/write": ({ sessionId, ...file }) => sessions.get(sessionId).apps.write(file),
    "app/file": async ({ sessionId, appId, uri }) => ({ path: await sessions.get(sessionId).apps.file(appId, uri) }),
    "app/note": (params) => {
      sessions.get(params.sessionId).apps.note(params.appId, params.text, params.pressed);
      return null;
    },
    "app/tools": ({ sessionId, appId, tools }, socket) => {
      const page = (socket.data.page ??= { ask: (call) => send(socket, { event: "app_call", ...call }) });
      sessions.get(sessionId).apps.hasTools(appId, page, tools);
      return null;
    },
    "app/answer": ({ sessionId, call, result, error = "The App could not do this" }, { data }) => {
      if (data.page) sessions.get(sessionId).apps.answer(data.page, call, result ? { result } : { error });
      return null;
    },
    "app/state": ({ sessionId, appId }) => sessions.get(sessionId).apps.state(appId),
    "app/keep_state": ({ sessionId, appId, state }) => {
      sessions.get(sessionId).apps.keepState(appId, state);
      return null;
    },
    "config/set": (params) => {
      config.set(params);
      return null;
    },
    "computer_use/status": async () => ({
      ...(await computer.status()),
      program: options.holder ? toAllow(options.holder.program) : await responsibleProgram(),
      upgrade: options.holder?.upgrade?.isDue() ?? false,
    }),
    "computer_use/upgrade": async (_, socket) => {
      if (!maySitHere(socket)) throw new Error("Only Veynode on that computer itself can do this");
      if (!options.holder?.upgrade?.isDue()) return null;
      options.holder.upgrade.make();
      // The switches in System Settings would stay on for the one before, and do nothing for this one.
      for (const permission of ["Accessibility", "ScreenCapture"])
        await Bun.spawn(["/usr/bin/tccutil", "reset", permission, "com.veynode.computer-use"], {
          stdout: "ignore",
          stderr: "ignore",
        }).exited;
      computer.forget();
      return null;
    },
    "computer_use/settings": async (params) => {
      // First the one that was asked for, and then what else is missing.
      const { missing } = await computer.status();
      openPermissions([params.permission, ...missing.filter((one) => one !== params.permission)], options.holder);
      return null;
    },
    "editor/themes": () => themes.list(),
    "editor/theme": ({ name }) => themes.read(name),
    "editor/programs": () => installedEditors(),
    "editor/open": ({ id, path }) => done(openInEditor(id, path)),
    "microphone/status": async () => (await desktop.voice?.look()) ?? null,
    "microphone/change": async ({ step }) => (await desktop.voice?.change(step)) ?? null,
    "microphone/settings": async () => {
      await openSoundSettings();
      return null;
    },
    "computer/route": ({ id }) => devices.route(id) ?? null,
    "localhost/open": async (params, socket) => {
      if (!maySitHere(socket)) throw new Error("Only Veynode on that computer itself can do this");
      return { url: await localhosts.open(params) };
    },
    "localhost/close": ({ id }) => {
      localhosts.end(id);
      return null;
    },
    "localhost/give": async ({ port }, socket) => {
      const { data } = socket;
      if (!data.remote || data.tunnel) throw new Error("This is only for another computer");
      const tunnel = await giveLocalhost(port, socket, isOwnPort);
      // It went meanwhile.
      if (!sockets.has(socket)) tunnel.close();
      data.tunnel = tunnel;
      // It is no page, and hears of nothing else.
      sockets.delete(socket);
      return null;
    },
    "computer_use/stop": async ({ sessionId: one }) => {
      const { sessionId, others = [] } = computer.using ?? {};
      const all = sessionId === undefined ? [] : [sessionId, ...others];
      const ended = one === undefined ? all : all.filter((id) => id === one);
      await Promise.all(ended.map(async (id) => forOthers.stop(id) || (await cancel(id))));
      return null;
    },
    "computer_use/run": (params, socket) => forOthers.run(socket, params),
    "computer_use/release": (params) => {
      forOthers.release(params);
      return null;
    },
    "server/add": (params) => {
      servers.add(params.name, params.config);
      return null;
    },
    "server/edit": (params) => {
      servers.edit(params);
      return null;
    },
    "server/remove": (params) => {
      servers.remove(params.name);
      return null;
    },
    "server/switch": (params) => {
      servers.switch(params.name, params.on);
      return null;
    },
    "server/share": ({ name, on, id }) => {
      servers.share(name, on, id);
      if (!on) serversForOthers.close(name);
      return null;
    },
    "server/sign_in": (params) => servers.signIn(params),
    "server/sign_in_tab": (params) => signInTabs.open(params),
    "store/apps": () => marketplace.apps(),
    "store/picture": ({ id }) => marketplace.picture(id),
    "server/logo": ({ name }) => servers.logo(name),
    "server/stay": async ({ name, of }) => {
      if (of === undefined) servers.get(name).stay();
      else
        await othersNow()
          .find(({ id }) => id === of)
          ?.askServer("server/stay", { name });
      return null;
    },
    "server/tools": (params) => serversForOthers.tools(params),
    "server/view": (params) => serversForOthers.view(params),
    "server/read": (params) => serversForOthers.read(params),
    "server/call": (params, socket) => serversForOthers.call(socket, params),
    "server/cancel": ({ call }, socket) => {
      serversForOthers.cancel(socket, call);
      return null;
    },
    "server/rest": ({ sessionId }, socket) => {
      serversForOthers.rest(socket, sessionId);
      return null;
    },
    "server/let_go": ({ sessionId }, socket) => {
      serversForOthers.letGo(socket, sessionId);
      return null;
    },
    "command/start": (params, socket) => commandsForOthers.start(params, callerOf(socket)),
    "command/use": (params, socket) => commandsForOthers.use(socket, params, callerOf(socket)),
    "command/cancel": ({ call }, socket) => {
      commandsForOthers.cancel(socket, call);
      return null;
    },
    "command/end": ({ sessionId, terminal }) => {
      commandsForOthers.end(sessionId, terminal);
      return null;
    },
    "chat/begin": (params, socket) => ({ chat: sessions.forOthers.begin(params, callerOf(socket)) }),
    "chat/send": (params, socket) => ({ status: sessions.forOthers.send(params, callerOf(socket)) }),
    "chat/outcome": (params) => sessions.forOthers.outcome(params),
    "chat/stop": (params) => {
      sessions.forOthers.stop(params);
      return null;
    },
    "server/connect": async (params) => {
      await servers.connect(params.name);
      return null;
    },
    "server/version": ({ name }) => servers.get(name).version(),
    "server/update": async ({ name }) => {
      await servers.restart(name);
      return null;
    },
    "own_app/update": async ({ app }) => {
      await servers.updateOwn(app);
      return null;
    },
    "account/read": () => account.read({ toShow: true }),
    "account/sign_up": (params) => account.signUp(params),
    "account/sign_in": (params) => account.signIn(params),
    "account/verified": () => account.verified(),
    "account/recover": (params) => account.recover(params),
    "account/start_over": () => account.startOver(),
    "account/forgot": (params) => done(account.forgot(params)),
    "account/login_code": () => account.loginCode(),
    "account/controlled_code": () => account.controlledCode(),
    "account/show_scan": () => account.showScan(),
    "account/scanned": (params) => account.scanned(params),
    "account/let_in": (params) => done(account.letIn(params)),
    "account/ask_page": (params) => account.askPage(params),
    "account/page_answer": (params) => account.pageAnswer(params),
    "account/peek": (params) => account.peek(params),
    "account/join": (params) => done(account.join(params)),
    "account/change_password": (params) => done(account.changePassword(params)),
    "account/set_password": (params) => done(account.setPassword(params)),
    "account/recovery_code": (params) => account.recoveryCode(params),
    "account/password_off": (params) => account.turnPasswordOff(params),
    "account/remove_device": (params) => done(account.removeDevice(params)),
    "account/remove_passkey": (params) => done(account.removePasskey(params)),
    "account/providers": () => account.providers(),
    "account/disconnect": (params) => done(account.disconnect(params)),
    "account/sign_out": () => done(account.signOut()),
    "account/delete": (params) => account.delete(params),
    "notices/set": ({ done, push }, { data }) => {
      if (push && !isPushService(push.endpoint)) throw new Error("Veynode does not know this browser's push service");
      if (push) pushes.set({ push, done, device: data.remote?.device });
      // Every browser here has a push service. Only the window has none, and hears it also while it is closed.
      else if (data.remote) data.notices = { done };
      else pushes.setWindow({ done });
      return null;
    },
    "notices/remove": ({ endpoint }, { data }) => {
      data.notices = undefined;
      if (endpoint === undefined && !data.remote) pushes.setWindow(undefined);
      if (endpoint !== undefined) pushes.keep(({ push }) => push.endpoint !== endpoint);
      return null;
    },
    "notices/attend": ({ ago }, { data }) => {
      if (ago === null) notices.leave(data);
      data.attendedAt = ago === null ? undefined : Date.now() - ago;
      data.usedAt = data.attendedAt ?? data.usedAt;
      if (ago !== null) updates?.used(Date.now() - ago);
      notices.look();
      return null;
    },
    "notices/allow": async ({ ask }) => ({ let: await (ask ? systemNotices.ask() : systemNotices.status()) }),
    "notices/show": ({ notice }) => done(systemNotices.show(notice)),
    "scheduled/set": async ({ id, task }) => {
      const unread = task.chat === undefined ? undefined : sessions.unread(task.chat);
      if (unread) await following.fill(unread);
      return scheduled.set(task, id);
    },
    "scheduled/remove": ({ id }) => {
      scheduled.remove(id);
      return null;
    },
    "scheduled/run": ({ id }) => {
      scheduled.run(id);
      return null;
    },
    "scheduled/pause": ({ id, paused }) => {
      scheduled.pause(id, paused);
      return null;
    },
    "scheduled/see": ({ id }) => {
      scheduled.see(id);
      return null;
    },
    "scheduled/forbid": ({ id, allowance }) => {
      scheduled.forbid(id, allowance);
      return null;
    },
    "scheduled/result": ({ id, run }) => scheduled.resultOf(id, run),
    "update/check": () => done(updating().check()),
    "update/now": ({ anyway }) => updating().change(anyway),
  };

  async function answer<M extends Method>(method: M, params: Params<M>, socket: Socket): Promise<Results[M]> {
    if (socket.data.remote && ONLY_HERE.test(method))
      throw new Error("Only Veynode on that computer itself can do this");
    const result = await answers[method](params, socket);
    if (socket.data.remote && isDeed(method, params, result)) awake.used();
    return result;
  }

  function begin(socket: Socket): void {
    sockets.add(socket);
    // It hears of them in a moment.
    queueMicrotask(lookForServers);
    send(socket, {
      event: "hello",
      protocol: PROTOCOL_VERSION,
      oldest: OLDEST_PROTOCOL,
      agents: agents.installed(),
      removedAgents: agents.removed(),
      ...toldSessions.since(socket.data.since, sessions.list()),
      global: { session: sessions.global.session, bench: benchFor(socket, sessions.global.bench.state) },
      running: running.all(),
      folderIcons: folderIcons.all(),
      servers: servers.list(),
      ownApps: servers.ownStates(),
      config: config.get(),
      computerUse: computer.using,
      hasScreen: computer.isThere,
      device: options.account.now()?.identity.publicKey,
      name: thisComputer(),
      system: SYSTEM,
      form: options.form,
      ...(options.macModel !== undefined && { macModel: options.macModel }),
      ...(options.machineHash !== undefined && { machineHash: options.machineHash }),
      hasDesktop: hasDesktop(),
      canPreventSleep: options.holdOffSleep !== undefined,
      dragsOut: !socket.data.remote && desktop.dragsOut,
      webEngines: pages.engines,
      update: updates?.now,
      scheduled: scheduled.told(),
      copies: copying.all,
      ...(socket.data.remote ? { computers: [] } : devicesNow()),
      ...(maySitHere(socket) && { localhosts: localhosts.list() }),
    });
  }

  let isStopping = false;

  async function hear(socket: Socket, message: string | Uint8Array): Promise<void> {
    // Without an answer the page asks the next node. An answer would say that it was done.
    if (isStopping) return;
    if (typeof message !== "string") {
      if (socket.data.tunnel) {
        if (isPageAsked(message)) awake.used();
        return socket.data.tunnel.hear(message);
      }
      if (message.length < 4) return socket.close(1007, "Not a channel's message");
      const { channel, payload } = readFrame(message);
      updates?.used();
      // One that was closed a moment ago may still get some.
      const watching = socket.data.channels.get(channel);
      if (socket.data.remote && watching?.isDeed?.(payload)) awake.used();
      return watching?.type(payload);
    }
    let id: number | undefined;
    try {
      const request = parseRequest(message);
      id = request.id;
      const bytes: (string | Uint8Array)[] = [];
      const to =
        socket.aside && WITH_BYTES.test(request.method)
          ? { ...socket, send: (data: string | Uint8Array) => bytes.push(data) }
          : socket;
      const said = JSON.stringify({ id, result: await answer(request.method, request.params, to) });
      const isAside = bytes.length > 0 || (said.length > LONG && !IN_ORDER.test(request.method));
      if (socket.aside && isAside) socket.aside(...bytes, said);
      else socket.send(said);
    } catch (error) {
      if (error instanceof InvalidRequest) id = error.id;
      // Nobody to answer to.
      if (id === undefined) return socket.close(1007, "Not a request");
      send(socket, { id, error: error instanceof Error ? error.message : String(error) });
    }
  }

  function end(socket: Socket): void {
    sockets.delete(socket);
    socket.data.tunnel?.close();
    for (const channel of socket.data.channels.values()) channel.leave();
    forOthers.left(socket);
    serversForOthers.left(socket);
    commandsForOthers.left(socket);
    drafts.leave(socket.data.draft);
    if (socket.data.page) sessions.leaveApps(socket.data.page);
    socket.data.search?.abort();
    for (const find of socket.data.finds?.values() ?? []) find.abort();
    // Not `leave`: a line that broke may have been dead for a while, with what the agent said last never shown.
    notices.look();
  }

  function serveRemote(
    stream: Stream,
    remote: NonNullable<Browser["remote"]>,
    aside: NonNullable<Socket["aside"]>,
    since?: string,
  ): void {
    const socket: Socket = {
      data: {
        open: new Map(),
        paused: new Set(),
        channels: new Map(),
        remote,
        icons: new Map(),
        ...(since && { since }),
      },
      send: stream.send,
      aside,
      close: () => {
        stream.close();
        end(socket);
      },
    };
    stream.onMessage = (message) => void hear(socket, message);
    stream.onClose = () => end(socket);
    begin(socket);
  }

  entry.port = server.port ?? 0;
  servers.port = server.port ?? 0;
  servers.start();
  awake.settle();

  return {
    port: server.port,
    /** `goesOn`: it starts again at once, and the agents at work wait for it. */
    stop: async (goesOn = false) => {
      isStopping = true;
      if (goesOn) await sessions.hold();
      config.close();
      drafts.close();
      notices.stop();
      outbox.stop();
      mover.close();
      setting.close();
      giving.close();
      copying.close();
      files.close();
      shots.watch(false);
      tray?.close();
      updates?.stop();
      scheduled.close();
      sessions.close();
      const ended = agentsEnded();
      options.terminals.close();
      following.close();
      syncing.close();
      history.close();
      agents.close();
      signInTabs.close();
      desktop.stop();
      await pages.stop();
      await computer.close();
      clearInterval(confirming);
      clearInterval(lookingForServers);
      line.keep(undefined);
      others.stop();
      localhosts.stop();
      await devices.stop();
      await servers.close();
      await ended;
      await server.stop(true);
    },
  };
}
