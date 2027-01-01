import type {
  AppView,
  Params,
  AvailableCommand,
  BenchTab,
  ContentBlock,
  LaterPrompt,
  PromptContent,
  Session,
  SessionEvent,
  SessionState,
  Setup,
} from "@veynode/protocol";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { readJson, replaceFile } from "./json-file";
import { LogFile } from "./log-file";

export type Planned = { cron: string; what: string; once?: true | undefined };

/** What is kept of a session for the agent that works in it. */
type AgentRecord = {
  /** The agent's own id for it, to go on with it in a new process. */
  agentSessionId: string | null;
  state: Omit<
    SessionState,
    | "commands"
    | "queue"
    | "later"
    | "goesOnAt"
    | "suggestion"
    | "wakes"
    | "starting"
    | "tasks"
    | "endedTasks"
    | "notes"
    | "bench"
    | "setup"
  > & { commands: AvailableCommand[] };
  /** The last entry of the log the agent knows of. Without it the agent knows all. */
  seen?: number | undefined;
  /** The tasks that Claude Code does at a time while it runs, by id, and when each is over for sure. */
  timers?: Record<string, number> | undefined;
  /** Of these what they are to do, and when: the line of cron. */
  planned?: Record<string, Planned> | undefined;
};

/** A Veynode that writes something an older one would misread or lose has to raise it. */
const VERSION = 3;

/** A chat on another computer, `device`. `waits`: this one is to hear how its work comes out. */
export type FarChat = { chat: string; device: string; agent: string; title: string; waits?: true | undefined };

/** What is kept of a session besides its log. */
export type SessionRecord = AgentRecord & {
  version?: number;
  session: Session;
  /** The repository folder it last worked in: `Session.branch` is read there. */
  worksIn?: string | undefined;
  /** The person gave it its title. */
  renamed?: true;
  /** What a terminal session was called before any program set its title, to return to when one clears it. */
  defaultTitle?: string | undefined;
  /** The agents that worked in it before this one, by id. One that gets it back goes on where it was. */
  earlier?: Record<string, AgentRecord>;
  /** Not there until the person changes them. */
  bench?: BenchTab[];
  /** The tabs that were closed because it was archived. They come back with it. */
  putAway?: BenchTab[] | undefined;
  /** It keeps the tabs of Global, the row Tabs in the sidebar, and is in no list. There is one. */
  isSidebar?: true;
  /** It was begun only to read and tell, until the person chooses another mode. */
  onlyTells?: true | undefined;
  /** Of a chat that was begun from another one: the session of its agent there, until it has a copy of that. */
  from?: string | undefined;
  /** It is here because the agent has it, and the person has written nothing in it here. */
  synced?: true | undefined;
  /** Its agent is still to forget what the log does not have any more. */
  backTo?: BackTo | undefined;
  /** The chats whose agents and its own may write to each other. */
  linked?: string[];
  /** Those that wait to hear when it is done. */
  askers?: string[] | undefined;
  /** What its agent has begun on other computers. */
  farChats?: FarChat[] | undefined;
  /** Another chat began it, and the person has written in it since. */
  joined?: true | undefined;
  /** The last entry of its log when they heard of it, while something it had left running went on. */
  toldAt?: number | undefined;
  /** Those that heard that it failed: they hear how it ends if it goes on with the same. */
  failedFor?: string[] | undefined;
  /** The chats on other computers that it was or is, by their ids, the last one at the end. */
  twins?: Record<string, Twin>;
  /** It was given to another computer, and that has not said yet whether it has it. */
  leaving?: Leaving | undefined;
  /** It went on at another computer, and is not put away for what runs in its terminals. */
  runsOn?: true | undefined;
  /** How it is to go on at another computer once its agent is done. */
  plan?: (Omit<Params<"session/move">, "sessionId"> & { asks?: true }) | undefined;
  /** The tab of the terminal in which packages were installed last, once it had come from another computer. */
  installedIn?: string | undefined;
  /** How its project comes to this computer. Until that is there nothing begins here. `by`: the time it was asked for. */
  setup?: Setup | undefined;
  setUpBy?: string | undefined;
  /** It is called by that project until something is asked in it. */
  isUnasked?: true | undefined;
  /** The chat in a tab that a session of tabs has its title from. */
  namedBy?: string | undefined;
  /** What it was to be set to, of which its agent has not said yet that it has it. */
  wanted?: [id: string, value: string | boolean][] | undefined;
  /** What the person was told last when it went to another computer: that is not asked again. */
  told?: Told | undefined;
  /** The last moves that brought it here. */
  arrivals?: string[];
  /** Where the secrets are that the person gave for a file. Only where: the rest of what is known of them is nowhere. */
  secrets?: { path: string; name: string }[];
  /** A stop requested before a restart. Older nodes also marked turns they replayed. */
  cut?: "went on" | "stopped" | undefined;
  /** Its agent was left to the next node, by this key (acp/agent-host.ts), in the middle of a turn or beside one. */
  held?: { key: string; at: number; inTurn: boolean } | undefined;
};

/**
 * How a chat was when it went on at another computer, or came from there. `move`: that time, and `seq`: the last entry of
 * its own log that the other one knows of. The rest is its folder: `FolderState` of `server/moving-git.ts`. Without a
 * `tree` it was never there itself, but a chat that it goes on from: then `head` is the last commit that one has.
 * `computer`: where that is. `agent`: which one worked in this one then. `env`: the hashes of files such as `.env` there,
 * as they were when it had the same as the other one.
 */
export type Twin = {
  move: string;
  seq: number;
  head: string;
  branch: string;
  tree?: string;
  computer?: string | undefined;
  agent?: string | undefined;
  env?: Record<string, string> | undefined;
};
/** `to`: the computer. */
export type Leaving = Twin & { tree: string; to: string };
/** The computer of the last one: they are in the order in which it went. */
export const lastPlaceOf = (twins: Record<string, Twin>): string | undefined => Object.values(twins).at(-1)?.computer;
/** `stays`: in words. `env`: by path, how it was here and there. */
export type Told = { stays: string[]; env: Record<string, string> };
/** The `seq` of one after which the log was cut to before it was given. */
export const CUT = -1;

/**
 * The prompt of the person's that an agent is to go back to: before it. `seq`: where it was in the log. `words`: how it
 * begins. `after`: how many later
 * ones begin the same way, and `all`: how many there are of them.
 */
export type BackTo = { seq: number; words: string; after: number; all: number };

/**
 * What a session does at a time. `at` of `goOn`: when it goes on by itself; not there while it does. `left`: how often it
 * may, without a word of the person's.
 */
export type KeptLater = { prompts: LaterPrompt[]; goOn?: { at?: number | undefined; left: number } | undefined };

type SentFile = Extract<PromptContent, { type: "file" }>;
type FileInPlace = Extract<PromptContent, { type: "path" }>;
/** A file on its way to another computer. `path`: in the folder of these. `data`: base64. */
type GivenFile = { of: "files" | "views" | "app-states"; path: string; data: string };
type FileLink = Extract<ContentBlock, { type: "resource_link" }>;

/** What a disk takes in one name, in bytes, with room for what an agent may add to it. */
const LONGEST_NAME = 200;

/** A file that stays where it is. The agent reads it with its own rights, as if the person had written the path. */
export function linkTo(path: string): FileLink {
  const about = statSync(path, { throwIfNoEntry: false });
  if (about?.isDirectory()) throw new Error(`${basename(path)} is a folder`);
  if (!about?.isFile()) throw new Error(`${basename(path)} is not there any more`);
  return { type: "resource_link", uri: pathToFileURL(path).href, name: basename(path), size: about.size };
}

/** The name without what would lead out of its folder, and cut before its ending when it is too long. */
export function fileName(name: string): string {
  const clean = name.replace(/[/\\]|\p{Cc}/gu, "-");
  if (/^\.*$/.test(clean)) return "file";
  const [ending = ""] = /\.[^.]{1,16}$/.exec(clean) ?? [];
  const stem = [...clean.slice(0, clean.length - ending.length)];
  while (Buffer.byteLength(stem.join("") + ending) > LONGEST_NAME) stem.pop();
  return stem.join("") + ending;
}

/**
 * The sessions on disk, a folder for each: `session.json`, and the log in `events.jsonl` (`log-file.ts`). Beside them, in
 * `folders`, the ones made for sessions without a folder, and in `files` what people sent with their prompts, by session.
 */
export class SessionStore {
  readonly #folder: string;
  readonly #made: string;
  readonly #files: string;
  readonly #deleted: string;
  /** What the disk did not take, as when it is full. */
  readonly #unwritten = new Set<string>();

  readonly home: string;

  constructor(home: string) {
    this.home = resolve(home);
    this.#folder = join(this.home, "sessions");
    this.#made = join(this.home, "folders");
    this.#files = join(this.home, "files");
    this.#deleted = join(this.home, "deleted-sessions.json");
    // Conversations hold code and secrets: nobody else on this computer reads them.
    mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
    mkdirSync(this.#made, { recursive: true, mode: 0o700 });
    mkdirSync(this.#files, { recursive: true, mode: 0o700 });
  }

  all(): SessionRecord[] {
    // Those of drafts that a crash left behind.
    for (const id of readdirSync(this.#made)) if (!existsSync(join(this.#folder, id))) this.#removeMade(id);
    for (const id of readdirSync(this.#files)) if (!existsSync(join(this.#folder, id))) this.#removeFiles(id);
    const known = new Map<string, unknown>();
    /** The first that was equal. An agent offers the same commands in each of its sessions, a hundred of them. */
    const once = <T>(value: T): T => {
      const text = JSON.stringify(value);
      if (!known.has(text)) known.set(text, value);
      return known.get(text) as T;
    };
    return this.ids().flatMap((id) => {
      try {
        const record = JSON.parse(readFileSync(join(this.#folder, id, "session.json"), "utf8")) as SessionRecord;
        if ((record.version ?? 1) > VERSION) throw new Error("A newer Veynode wrote it");
        for (const { state } of [record, ...Object.values(record.earlier ?? {})]) {
          state.commands = once(state.commands);
          state.config = once(state.config);
        }
        return [record];
      } catch (error) {
        console.warn(`Session ${id} cannot be read and is left out:`, error);
        return [];
      }
    });
  }

  /** Of all there are, also of those that `all` leaves out. */
  ids(): string[] {
    return readdirSync(this.#folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? [one.name] : []));
  }

  /** Whether the disk took it. A session goes on when that does not. */
  save(record: SessionRecord): boolean {
    const { id } = record.session;
    const file = join(this.#folder, id, "session.json");
    try {
      // An older one would list Global as a terminal, and delete a whole chat of a session that has no tab, as it does a
      // side chat that was left over. It leaves out what is above the version it knows, and still reads all the others.
      const version = record.session.full ? VERSION : record.isSidebar ? 2 : 1;
      replaceFile(file, JSON.stringify({ ...record, version }));
      this.#unwritten.delete(id);
      return true;
    } catch (error) {
      if (!this.#unwritten.has(id)) console.warn(`Session ${id} cannot be written:`, error);
      this.#unwritten.add(id);
      return false;
    }
  }

  /** The prompts that wait for the agent, so that they are there when the node was started again. */
  saveQueue(id: string, queue: SessionState["queue"]): boolean {
    return this.#saveWaiting(id, "queue.json", queue.length > 0 ? queue : undefined);
  }

  /** What it does at a time, for the same reason. */
  saveLater(id: string, later: KeptLater): void {
    this.#saveWaiting(id, "later.json", later.prompts.length > 0 || later.goOn ? later : undefined);
  }

  #saveWaiting(id: string, name: string, what: unknown): boolean {
    const file = join(this.#folder, id, name);
    try {
      if (what) replaceFile(file, JSON.stringify(what));
      else rmSync(file, { force: true });
      return true;
    } catch (error) {
      console.warn(`What waits in session ${id} cannot be written:`, error);
      return false;
    }
  }

  readLater(id: string): KeptLater {
    const later = readJson<Partial<KeptLater>>(join(this.#folder, id, "later.json"));
    return { ...later, prompts: Array.isArray(later?.prompts) ? later.prompts : [] };
  }

  readQueue(id: string): SessionState["queue"] {
    const queue = readJson<SessionState["queue"]>(join(this.#folder, id, "queue.json"));
    return Array.isArray(queue) ? queue : [];
  }

  isSaved(id: string): boolean {
    return !this.#unwritten.has(id);
  }

  /** Where the log of a session is. */
  logOf(id: string): string {
    return join(this.#folder, id, "events.jsonl");
  }

  /** Lets go of the entries of a log that are not among these, and of what is kept of Apps that no entry names any more. */
  keepOnly(id: string, among: (events: SessionEvent[]) => SessionEvent[]): void {
    try {
      const file = this.logOf(id);
      const events: SessionEvent[] = [];
      new LogFile(file, (event) => events.push(event));
      const kept = among(events);
      if (kept.length === events.length) return;
      replaceFile(file, kept.map((event) => `${JSON.stringify(event)}\n`).join(""));
      const views = new Set(kept.flatMap((event) => (event.type === "app" ? [`${event.app.view}.json`] : [])));
      const folder = join(this.#folder, id, "views");
      for (const name of existsSync(folder) ? readdirSync(folder) : [])
        if (!views.has(name)) rmSync(join(folder, name), { force: true });
      const apps = new Set(kept.flatMap((event) => (event.type === "app" ? [`${event.app.id}.json`] : [])));
      const states = join(this.#folder, id, "app-states");
      for (const name of existsSync(states) ? readdirSync(states) : [])
        if (!apps.has(name)) rmSync(join(states, name), { force: true });
    } catch (error) {
      console.warn(`The log of ${id} cannot be made shorter:`, error);
    }
  }

  /** Gives a new session the log of another one, with what that names: the pages of Apps and their state, and what was sent. */
  copy(from: string, to: string, log: Iterable<string>): void {
    for (const name of ["views", "app-states"]) {
      const folder = join(this.#folder, from, name);
      if (existsSync(folder)) cpSync(folder, join(this.#folder, to, name), { recursive: true });
    }
    cpSync(this.filesOf(from), this.filesOf(to), { recursive: true });
    const renamed = function* () {
      for (const piece of log) yield piece.replaceAll(`/files/${from}/`, `/files/${to}/`);
    };
    replaceFile(this.logOf(to), renamed());
  }

  /** What a chat brings from another computer: its log, and the files that names. */
  receive(id: string, files: GivenFile[], log: string): void {
    this.receiveFiles(id, files);
    mkdirSync(join(this.#folder, id), { recursive: true, mode: 0o700 });
    replaceFile(this.logOf(id), log);
  }

  #placesOf(id: string): Record<GivenFile["of"], string> {
    const [views, states] = ["views", "app-states"].map((name) => join(this.#folder, id, name));
    return { files: this.filesOf(id), views: views!, "app-states": states! };
  }

  receiveFiles(id: string, files: GivenFile[]): void {
    const places = this.#placesOf(id);
    for (const { of, path, data } of files) {
      const file = join(places[of], path);
      if (!file.startsWith(places[of] + sep)) throw new Error("A file of this chat has no place here");
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(file, Buffer.from(data, "base64"), { mode: 0o600 });
    }
  }

  /** What `receive` takes on another computer, of what this part of the log names. Throws when it is too many bytes. */
  filesToGive(id: string, log: string, most: number): GivenFile[] {
    const places = this.#placesOf(id);
    let bytes = 0;
    return (["files", "views", "app-states"] as const).flatMap((of) => {
      if (!existsSync(places[of])) return [];
      return readdirSync(places[of], { recursive: true, withFileTypes: true }).flatMap((one) => {
        if (!one.isFile()) return [];
        const file = join(one.parentPath, one.name);
        // Each file of a prompt is in a folder of its own, and what is of an App is kept under a name that the log has.
        const [name = ""] = file.slice(places[of].length + 1).split(sep);
        if (!log.includes(name.replace(/\.json$/, ""))) return [];
        bytes += statSync(file).size;
        if (bytes > most) throw new Error("The files that were sent in this chat are too large to go along");
        const path = file.slice(places[of].length + 1).replaceAll(sep, "/");
        return [{ of, path, data: readFileSync(file).toString("base64") }];
      });
    });
  }

  /** Keeps an App's page with the session, once however often it is shown. */
  keepView(id: string, view: AppView): string {
    const text = JSON.stringify(view);
    const name = createHash("sha256").update(text).digest("hex").slice(0, 32);
    replaceFile(join(this.#folder, id, "views", `${name}.json`), text);
    return name;
  }

  readView(id: string, name: string): AppView {
    return JSON.parse(readFileSync(join(this.#folder, id, "views", `${name}.json`), "utf8")) as AppView;
  }

  /** What an App keeps of its own state. `appId`: one that the log has, and no text of a page's. */
  keepAppState(id: string, appId: string, state: Record<string, unknown> | null): void {
    const file = this.#appStateOf(id, appId);
    if (state) replaceFile(file, JSON.stringify(state));
    else rmSync(file, { force: true });
  }

  readAppState(id: string, appId: string): Record<string, unknown> | null {
    return readJson<Record<string, unknown>>(this.#appStateOf(id, appId)) ?? null;
  }

  #appStateOf(id: string, appId: string): string {
    return join(this.#folder, id, "app-states", `${appId}.json`);
  }

  /** The sessions of agents, by their ids there, whose chats the person deleted here: they are not to come back. */
  deleted(): Set<string> {
    const ids = readJson<unknown>(this.#deleted);
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []);
  }

  saveDeleted(ids: Set<string>): void {
    try {
      replaceFile(this.#deleted, JSON.stringify([...ids]));
    } catch (error) {
      console.warn("Which chats were deleted cannot be written:", error);
    }
  }

  /** An empty folder for a session to work in. */
  makeFolder(id: string): string {
    const folder = join(this.#made, id);
    mkdirSync(folder, { mode: 0o700 });
    return folder;
  }

  /** Where the files sent to a session are. The agent may read there without asking. */
  filesOf(id: string): string {
    const folder = join(this.#files, id);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    return folder;
  }

  /** Keeps a file under its own name, in a folder of its own: two may have the same name. */
  keepFile(id: string, { name, mimeType, data }: SentFile): FileLink {
    const folder = join(this.filesOf(id), crypto.randomUUID().slice(0, 8));
    mkdirSync(folder, { mode: 0o700 });
    const path = join(folder, fileName(name));
    const bytes = Buffer.from(data, "base64");
    writeFileSync(path, bytes, { mode: 0o600 });
    return {
      type: "resource_link",
      uri: pathToFileURL(path).href,
      name,
      size: bytes.length,
      ...(mimeType && { mimeType }),
    };
  }

  /** What was sent as this link. What `keepFile` kept is kept no longer; any other file is the person's own. */
  takeFile(id: string, { uri, name, mimeType }: FileLink): SentFile | FileInPlace {
    const path = fileURLToPath(uri);
    if (!path.startsWith(this.filesOf(id) + sep)) return { type: "path", path };
    const data = readFileSync(path).toString("base64");
    rmSync(dirname(path), { recursive: true, force: true });
    return { type: "file", name, data, ...(mimeType && { mimeType }) };
  }

  remove(id: string): void {
    this.#unwritten.delete(id);
    rmSync(join(this.#folder, id), { recursive: true, force: true });
    this.#removeFiles(id);
    this.#removeMade(id);
  }

  #removeFiles(id: string): void {
    rmSync(join(this.#files, id), { recursive: true, force: true });
  }

  /** What the agent made in a folder of ours stays: only an empty one goes with its session. */
  #removeMade(id: string): void {
    try {
      rmdirSync(join(this.#made, id));
    } catch {
      // There is none, or there is something in it.
    }
  }
}
