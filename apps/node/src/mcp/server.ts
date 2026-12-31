import type {
  CallToolResult,
  Client,
  ProtocolEra,
  StreamableHTTPClientTransport,
  Tool,
} from "@modelcontextprotocol/client";
import type { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type {
  AppCsp,
  AppEntry,
  AppResult,
  AppView,
  FileApp,
  McpServerConfig,
  McpServerInfo,
  ServerVersion,
} from "@veynode/protocol";
import { homedir } from "node:os";

import { version } from "../../package.json";
import { endTree, isWindows, withSearchPath } from "../programs";
import { wordsOf } from "./config";
import { FILE_APPS, filesOf } from "./file-apps";
import { iconOf } from "./logo";
import { ASK_NPM, packageOf, versionOf } from "./npx";
import type { SignIn } from "./sign-in";

/** What Veynode says it can show. Without this a server offers no Apps. */
const UI = "io.modelcontextprotocol/ui";
const APP_HTML = "text/html;profile=mcp-app";
/** A first start may have to download the server. */
const CONNECT_MS = 60_000;
/** What it speaks is asked again after this: one that was updated may speak more than before. */
const KNOWN_MS = 24 * 3600_000;
/** How long one has to end by itself, which is less than the SDK gives it. */
const END_MS = 1500;
/** A page shows a letter instead of the logo then. */
const LOGO_MS = 6000;
/** A tool may work for long. The agent, or the person, ends it before this. */
const CALL_MS = 30 * 60_000;

export type CallOptions = {
  signal?: AbortSignal;
  /** Whose agent calls. All chats share one process, which can tell them apart only by this. */
  chat?: string;
  onProgress?: (progress: { progress: number; total?: number | undefined; message?: string | undefined }) => void;
};

export type McpServerOptions = {
  /** See `KeptServer`. */
  id?: string | undefined;
  /** One of Veynode's own Apps. */
  isOwn?: boolean;
  /** It ends when nothing was asked of it for so long, and nobody holds it. */
  idleMs?: number | undefined;
  switchedOff?: boolean | undefined;
  shared?: boolean | undefined;
  /** What the person can open of it by themselves, as it was known last, and what keeps it when it is another. */
  entries?: AppEntry[] | undefined;
  /** And with a file. */
  opens?: FileApp[] | undefined;
  brings?: string[] | undefined;
  keepEntries?: ((known: { entries: AppEntry[]; opens: FileApp[]; brings: string[] }) => void) | undefined;
  /** The same of its own icon. Null: it has none. */
  logo?: string | null | undefined;
  keepLogo?: ((logo: string | null) => void) | undefined;
  /** For one with an address. */
  signIn?: SignIn | undefined;
};

/**
 * A server with an address was restarted, or let go of our session, and wants a new one. It says so before it does
 * anything. 404 is what it should answer, and many answer 400.
 */
function isForgotten(error: unknown): boolean {
  const { status, message } = error as { status?: unknown; message?: unknown };
  return status === 404 || (status === 400 && /session|not initialized/i.test(String(message)));
}

/** One MCP server, for all sessions. It starts when it is first needed, and again after it was lost. */
export class McpServer {
  readonly name: string;
  readonly id: string | undefined;
  readonly config: McpServerConfig;
  readonly signIn: SignIn | undefined;
  readonly #isOwn: boolean;
  readonly #idleMs: number | undefined;
  readonly #onChange: () => void;
  #client: Promise<Client> | undefined;
  /** Ends the connection of `#client`, also while it is being made. */
  #end: (() => Promise<void>) | undefined;
  #status: McpServerInfo["status"] = "off";
  #error: string | undefined;
  #closed = false;
  #switchedOff: boolean;
  #shared: boolean;
  #entries: AppEntry[];
  #opens: FileApp[];
  #brings: string[] | undefined;
  readonly #keepEntries: McpServerOptions["keepEntries"];
  #logo: string | null | undefined;
  readonly #keepLogo: McpServerOptions["keepLogo"];
  /** Who works with a connection now, and what ends it after the last one. */
  readonly #uses = new Map<Promise<Client>, { count: number; end?: (() => Promise<void>) | undefined }>();
  /** What is asked of it now. */
  #asked = 0;
  #idle: Timer | undefined;
  /**
   * What a program was found to speak: to ask that, a second one is started. Kept only while it rests by itself. One that
   * somebody starts anew may have been changed.
   */
  #speaks: { era: ProtocolEra | undefined; until: number } | undefined;
  /** Those it may keep something for, such as a browser it has open. */
  readonly #holders = new Set<object>();

  constructor(name: string, config: McpServerConfig, onChange: () => void, options: McpServerOptions = {}) {
    this.name = name;
    this.id = options.id;
    this.config = config;
    this.#onChange = onChange;
    this.signIn = options.signIn;
    this.#isOwn = options.isOwn ?? false;
    this.#idleMs = options.idleMs;
    this.#switchedOff = options.switchedOff ?? false;
    this.#shared = options.shared ?? false;
    this.#entries = options.entries ?? [];
    this.#opens = options.opens ?? [];
    this.#brings = options.brings;
    this.#keepEntries = options.keepEntries;
    this.#logo = options.logo;
    this.#keepLogo = options.keepLogo;
  }

  get info(): McpServerInfo {
    return {
      name: this.name,
      id: this.id ?? null,
      target: "url" in this.config ? this.config.url : this.config.command,
      pairs: Object.keys("url" in this.config ? this.config.headers : this.config.env),
      status: this.#status,
      error: this.#error,
      ...(this.#switchedOff && { switchedOff: true }),
      ...(this.#shared && { shared: true }),
      ...(this.#entries.length > 0 && { entries: this.#entries }),
      ...(this.#opens.length > 0 && { opens: this.#opens }),
      ...(this.signIn?.needsClient && { needsClient: this.signIn.back }),
    };
  }

  version = (): Promise<ServerVersion> => versionOf(this.config, environment());

  /** The tools whose Apps come when an agent calls them. Undefined: it has not been asked yet. */
  get brings(): string[] | undefined {
    return this.#brings;
  }

  get isOn(): boolean {
    return !this.#switchedOff;
  }

  /** Whether the agents on the person's other computers may use it. */
  share(on: boolean): void {
    this.#shared = on;
    this.#onChange();
  }

  /** Off, it runs for nobody. */
  async switch(on: boolean): Promise<void> {
    this.#switchedOff = !on;
    if (on) this.#onChange();
    else await this.rest();
  }

  /** It is not to rest until `letGo`. */
  hold(holder: object): void {
    this.#holders.add(holder);
    clearTimeout(this.#idle);
  }

  letGo(holder: object): void {
    if (this.#holders.delete(holder)) this.#restLater();
  }

  client(): Promise<Client> {
    if (this.#closed) return Promise.reject(new Error(`${this.name} was removed`));
    if (this.#switchedOff) return Promise.reject(new Error(`${this.name} is switched off in Veynode's Settings`));
    if (this.#client) return this.#client;
    const connecting = this.#connect();
    this.#client = connecting;
    this.#show("connecting");
    connecting.then(
      () => this.#client === connecting && this.#show("ready"),
      (error: unknown) => {
        if (this.#client !== connecting) return;
        this.#client = undefined;
        if (this.signIn?.isNeeded) this.#show("sign_in");
        else this.#show("failed", error instanceof Error ? error.message : String(error));
      },
    );
    return connecting;
  }

  /** Its tools as they are now. */
  tools = async (): Promise<Tool[]> => {
    const [tools, icons] = await this.use(async (client) => [await toolsOf(client), client.getServerVersion()?.icons]);
    const logo = await iconOf(icons);
    if (logo !== this.#logo) {
      this.#logo = logo;
      this.#keepLogo?.(logo);
    }
    const entries = tools
      .filter(isEntry)
      .map((tool) => ({ tool: tool.name, title: titleOf(tool), alone: mayBeAlone(tool) }));
    const opens = tools.flatMap(opensOf);
    const brings = tools.filter((tool) => viewOf(tool) && isFor("model", tool)).map(({ name }) => name);
    if (!Bun.deepEquals([entries, opens, brings], [this.#entries, this.#opens, this.#brings])) {
      this.#entries = entries;
      this.#opens = opens;
      this.#brings = brings;
      this.#keepEntries?.({ entries, opens, brings });
      this.#onChange();
    }
    return tools;
  };

  /** The same for the person. What a program prints as it fails is long: its row in Settings, at `where`, has it. */
  async toolsToOpen(where: string): Promise<Tool[]> {
    try {
      return await this.tools();
    } catch (error) {
      if (this.#status === "failed")
        throw new Error(`${this.name} does not start. ${where}, says why`, { cause: error });
      if (this.#status === "sign_in") throw new Error(`${this.name} needs you to sign in: ${where}`, { cause: error });
      throw error;
    }
  }

  /** Its own icon, or null. A program that never said is asked now. */
  async logo(): Promise<string | null> {
    const mayAsk = "command" in this.config && this.isOn && (this.#status === "off" || this.#status === "connecting");
    if (this.#logo === undefined && mayAsk)
      await Promise.race([this.tools().catch(() => undefined), Bun.sleep(LOGO_MS)]);
    return this.#logo ?? null;
  }

  call = (name: string, args: Record<string, unknown>, options: CallOptions = {}): Promise<CallToolResult> =>
    this.use((client) =>
      client.callTool(
        { name, arguments: args, ...(options.chat && { _meta: { "veynode/chat": options.chat } }) },
        {
          timeout: CALL_MS,
          ...(options.signal && { signal: options.signal }),
          ...(options.onProgress && { onprogress: options.onProgress }),
        },
      ),
    );

  /** The page behind a `ui://` address. */
  read = (uri: string): Promise<AppResult> => this.use((client) => client.readResource({ uri }));

  view = (uri: string): Promise<AppView> => this.use((client) => viewIn(client, uri));

  /** Everything that is asked of it goes through here, so that it does not rest meanwhile. */
  async use<T>(work: (client: Client) => Promise<T>): Promise<T> {
    this.#asked++;
    clearTimeout(this.#idle);
    try {
      const client = this.client();
      try {
        return await this.#workWith(client, work);
      } catch (error) {
        if (!isForgotten(error)) throw error;
        this.#forget(client);
        return await this.#workWith(this.client(), work);
      }
    } catch (error) {
      if (!this.signIn?.isNeeded) throw error;
      // It let us in before, and does not any more.
      if (this.#client) await this.rest().then(() => this.#show("sign_in"));
      throw new Error(`${this.name} needs the person to sign in: Veynode's Settings, MCP servers`, { cause: error });
    } finally {
      this.#asked--;
      this.#restLater();
    }
  }

  async #workWith<T>(client: Promise<Client>, work: (client: Client) => Promise<T>): Promise<T> {
    const use = this.#uses.get(client) ?? { count: 0 };
    this.#uses.set(client, use);
    use.count++;
    try {
      return await work(await client);
    } finally {
      if (--use.count === 0) {
        this.#uses.delete(client);
        void use.end?.();
      }
    }
  }

  /** The next one who needs it makes another connection. This one ends once the others have their answers, too. */
  #forget(client: Promise<Client>): void {
    // Another call may have done it.
    if (this.#client !== client) return;
    this.#client = undefined;
    const end = this.#end;
    const use = this.#uses.get(client);
    if (use) use.end = end;
    else void end?.();
  }

  /** The time until it rests begins again. */
  stay(): void {
    this.#restLater();
  }

  #restLater(): void {
    clearTimeout(this.#idle);
    if (this.#idleMs === undefined || this.#asked > 0 || this.#holders.size > 0 || !this.#client) return;
    this.#idle = setTimeout(() => void this.#rest(), this.#idleMs).unref();
  }

  /** Ends the connection, also with a server that has yet to answer. The next one who needs it makes another. */
  rest(): Promise<void> {
    this.#speaks = undefined;
    return this.#rest();
  }

  async #rest(): Promise<void> {
    const client = this.#client;
    this.#client = undefined;
    this.#show("off");
    await this.#end?.();
    // While connecting there may be a second process, to find out what the server speaks. It has ended after this.
    await client?.catch(() => undefined);
  }

  /** For good. */
  async close(): Promise<void> {
    this.#closed = true;
    clearTimeout(this.#idle);
    await this.rest();
  }

  async #connect(): Promise<Client> {
    // It may let everybody in by now.
    if (this.signIn) this.signIn.isNeeded = false;
    const stop = new AbortController();
    this.#end = () => Promise.resolve(stop.abort());
    const known = this.#speaks;
    if (known && Date.now() < known.until)
      try {
        return await this.#connectAs(stop, known.era);
      } catch (error) {
        // Somebody has ended it.
        if (this.#speaks !== known) throw error;
        // It may be another version now, that speaks something else.
        this.#speaks = undefined;
        this.#end = () => Promise.resolve(stop.abort());
      }
    const client = await this.#connectAs(stop);
    // One with an address is asked over the connection there is.
    if ("command" in this.config && !this.#isOwn && !stop.signal.aborted)
      this.#speaks = { era: client.getProtocolEra(), until: Date.now() + KNOWN_MS };
    return client;
  }

  /** `era`: what it spoke the last time. */
  async #connectAs(stop: AbortController, era?: ProtocolEra): Promise<Client> {
    // Not before: it is a third of what an idle node takes, and most have no server.
    const { Client } = await import("@modelcontextprotocol/client");
    const transport = await transportTo(this.config, this.signIn, era === "modern");
    stop.signal.throwIfAborted();
    const client = new Client(
      { name: "veynode", title: "Veynode", version },
      {
        capabilities: {
          extensions: { [UI]: { mimeTypes: [APP_HTML] }, ...FILE_APPS },
        },
        // Most servers still speak an older revision than the agents do. This one speaks both. To find out, a second
        // process is started: not for ours, which is known.
        versionNegotiation: { mode: this.#isOwn ? "legacy" : "auto" },
      },
    );
    this.#end = async () => {
      const pid = "pid" in transport ? transport.pid : null;
      // One that does not end by itself is killed by the SDK, and on Windows that is only the `cmd` around it.
      const late = isWindows && pid !== null ? setTimeout(() => endTree(pid), END_MS) : undefined;
      await transport.close().catch(() => undefined);
      clearTimeout(late);
      // A process the server started may still hold its output open: then nothing says that it is gone.
      stop.abort();
    };
    let words = "";
    if ("stderr" in transport)
      transport.stderr?.on("data", (chunk: Buffer) => (words = (words + String(chunk)).slice(-1000)));
    try {
      const known = era === "legacy" && { prior: { kind: era } };
      const connected = client.connect(transport, { timeout: CONNECT_MS, signal: stop.signal, ...known });
      // The SDK does not hear the signal while it asks this one what it speaks. A second process that it asks is waited
      // for: it ends at once.
      const ended = new Promise<never>((_, reject) => {
        if (era === "modern")
          stop.signal.addEventListener("abort", () => reject(stop.signal.reason as Error), { once: true });
      });
      await Promise.race([connected, ended]);
    } catch (error) {
      await client.close().catch(() => undefined);
      throw words.trim() ? new Error(words.trim(), { cause: error }) : error;
    }
    client.onclose = () => {
      void this.#client?.then(
        (current) => {
          if (current !== client) return;
          this.#client = undefined;
          this.#speaks = undefined;
          this.#show("off");
        },
        // By now it may be the next one, which fails or is ended: whoever asked for that hears it.
        () => undefined,
      );
    };
    return client;
  }

  #show(status: McpServerInfo["status"], error?: string): void {
    this.#status = status;
    this.#error = error;
    this.#onChange();
  }
}

const toolsOf = async (client: Client): Promise<Tool[]> =>
  client.getServerCapabilities()?.tools ? (await client.listTools()).tools : [];

async function viewIn(client: Client, uri: string): Promise<AppView> {
  const { contents } = await client.readResource({ uri });
  const page = contents.find(({ mimeType }) => mimeType?.replace(/\s/g, "") === APP_HTML);
  if (!page) throw new Error(`${uri} is not an App's page`);
  const html = "text" in page ? page.text : Buffer.from(page.blob, "base64").toString();
  const listed = async () =>
    client.getServerCapabilities()?.resources
      ? (await client.listResources().catch(() => undefined))?.resources.find((resource) => resource.uri === uri)
      : undefined;
  const ui = record((page._meta ?? (await listed())?._meta)?.ui);
  const permissions = record(ui.permissions);
  return {
    html,
    ...(ui.csp !== undefined && { csp: record(ui.csp) as AppCsp }),
    ...(permissions.clipboardWrite !== undefined && { mayCopy: true }),
    ...(permissions.microphone !== undefined && { wantsMicrophone: true }),
    ...(isLarge(ui) && { isLarge: true }),
  };
}

/** Whether a page is not made for the little room in a conversation, or wants to begin with more. */
function isLarge({ availableDisplayModes: modes, preferredDisplayMode: wanted }: Record<string, unknown>): boolean {
  const said = Array.isArray(modes) && modes.length > 0 ? (modes as unknown[]) : undefined;
  if (said && !said.includes("inline")) return said.includes("fullscreen");
  return wanted === "fullscreen" && (!said || said.includes(wanted));
}

/** `isModern`: it can be asked itself what it speaks. An older one may end when it is asked that. */
async function transportTo(
  config: McpServerConfig,
  signIn: SignIn | undefined,
  isModern = false,
): Promise<StdioClientTransport | StreamableHTTPClientTransport> {
  if ("url" in config) {
    const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/client");
    return new StreamableHTTPClientTransport(new URL(config.url), {
      requestInit: { headers: config.headers },
      ...(signIn && { authProvider: signIn }),
    });
  }
  const { StdioClientTransport } = await import("@modelcontextprotocol/client/stdio");
  const [command = "", ...args] = wordsOf(config.command);
  const env = { ...environment(), ...(packageOf(config.command)?.isLatest && ASK_NPM), ...config.env };
  // The SDK asks a second process, but only for its own class.
  const Transport = isModern ? class extends StdioClientTransport {} : StdioClientTransport;
  return new Transport({ command, args, cwd: homedir(), env, stderr: "pipe" });
}

/** The person's own, as a terminal has it. */
const environment = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(withSearchPath(process.env)).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};

/** The address of the page a tool brings. */
export function viewOf({ _meta }: Tool): string | undefined {
  // The second is how servers wrote it before the spec was done.
  const uri = record(_meta?.ui).resourceUri ?? _meta?.["ui/resourceUri"];
  return typeof uri === "string" && uri.startsWith("ui://") ? uri : undefined;
}

/** The files its App opens. */
export const opensOf = (tool: Tool): FileApp[] =>
  viewOf(tool)
    ? filesOf(tool).map(({ title, extensions }) => ({ tool: tool.name, title: title ?? titleOf(tool), extensions }))
    : [];

/** Whether a tool is for the agent, or for the Apps of its server. Both, when it does not say. */
export function isFor(who: "model" | "app", tool: Tool): boolean {
  // Only the person opens a file, whatever else it says.
  if (who === "model" && opensOf(tool).length > 0) return false;
  const { visibility } = record(tool._meta?.ui);
  return !Array.isArray(visibility) || visibility.includes(who);
}

/**
 * Where the person may open its App by themselves: only where the server says so, as MCP Apps has it. `thread` is for a
 * place in a conversation, `global` for one outside. Both are called with nothing.
 */
function placesOf(tool: Tool): unknown[] {
  const { entrypoints } = record(tool._meta?.ui);
  if (!viewOf(tool) || !Array.isArray(entrypoints) || tool.inputSchema.required?.length) return [];
  return entrypoints.map((entry) => record(entry).type).filter((type) => type === "thread" || type === "global");
}
const mayBeAlone = (tool: Tool): boolean => placesOf(tool).includes("global");
/** A chat takes both. */
export const isEntry = (tool: Tool): boolean => placesOf(tool).length > 0;

export const titleOf = (tool: Tool): string =>
  tool.title ?? tool.annotations?.title ?? tool.name.replace(/[_-]+/g, " ");
