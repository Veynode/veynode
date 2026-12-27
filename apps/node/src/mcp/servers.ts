import type { Tool } from "@modelcontextprotocol/client";
import type { McpServerConfig, McpServerInfo, OwnApp, OwnAppState, Params } from "@veynode/protocol";

import type { ConfigStore } from "../store/config";
import type { KeptServer, McpConfigStore } from "./config";
import { McpServer } from "./server";
import { logoOf } from "./logo";
import { OwnPackage } from "./own-package";
import { backPage, SignIn } from "./sign-in";

/** The name of the server that is part of the node: see veynode.ts. */
export const VEYNODE = "veynode";

/** An open Git page asks every 25 seconds. Its server keeps nothing that the next one would miss. */
const OWN_IDLE_MS = 2 * 60_000;
/** Every agent that starts asks each server for its tools, and uses few of them. A program takes some 100 MB. */
const IDLE_MS = 5 * 60_000;

/** The server of each App of Veynode's own: a program and its arguments, or the package that has its script. */
export type OwnPrograms = Record<OwnApp, string[] | OwnPackage>;

/** `begun`: the one before it, if there was one, does not count any more. `over`: it came to nothing. */
type SignInStep = "begun" | "done" | "over";

/** The MCP servers of this computer: those the person added, and behind `own` those of Veynode's own Apps. */
export class McpServers {
  /** Where a browser comes back to from a sign-in. The web app's service worker leaves what is under /api alone. */
  static readonly SIGNED_IN = "/api/signed-in";
  /** The node's. Known once it listens. */
  port = 0;
  readonly #store: McpConfigStore;
  readonly #config: Pick<ConfigStore, "get">;
  readonly #programs: OwnPrograms;
  readonly #servers = new Map<string, McpServer>();
  readonly #own = new Map<OwnApp, McpServer>();
  readonly #logos = new Map<string, Promise<string | null>>();
  readonly #listeners = new Set<(which: "status" | "servers" | "own") => void>();
  #onSignIn: (name: string, step: SignInStep) => void = () => {};

  constructor(store: McpConfigStore, config: Pick<ConfigStore, "get">, programs: OwnPrograms) {
    this.#store = store;
    this.#config = config;
    this.#programs = programs;
    for (const [name, config] of Object.entries(store.all())) this.#servers.set(name, this.#make(name, config));
    for (const one of Object.values(programs))
      if (one instanceof OwnPackage) {
        one.onChange = () => this.#tell("own");
        one.isAutomatic = () => config.get().autoUpdate && config.get().gitAutoUpdate;
      }
  }

  /** Has its own Apps come. And asks those whose Apps were kept by a Veynode before 0.2.0-beta.6: it did not say which are of use without a chat. */
  start(): void {
    for (const app of Object.keys(this.#programs) as OwnApp[]) if (this.#config.get()[app]) this.startOwn(app);
    for (const { name, info } of this.on())
      if (info.entries?.some(({ alone }) => alone === undefined)) this.#look(name);
  }

  /** `servers`: one came or went. `status`: only what is known of them changed. `own`: how it is with Veynode's own. */
  onChange(listener: (which: "status" | "servers" | "own") => void): void {
    this.#listeners.add(listener);
  }

  /** How it goes with the person's sign-ins, wherever they began them. */
  onSignIn(listener: (name: string, step: SignInStep) => void): void {
    this.#onSignIn = listener;
  }

  all(): McpServer[] {
    return [...this.#servers.values()];
  }

  /** Those an agent gets. */
  on(): McpServer[] {
    return this.all().filter(({ isOn }) => isOn);
  }

  list(): McpServerInfo[] {
    return this.all().map(({ info }) => info);
  }

  get(name: string): McpServer {
    const server = this.#servers.get(name);
    if (!server) throw new Error(`There is no MCP server called ${name} any more`);
    return server;
  }

  /** Throws when the person does not have this App of Veynode's own. */
  mustHaveOwn(app: OwnApp): void {
    if (!this.#config.get()[app]) throw new Error("This App is not installed. It is in the Marketplace");
  }

  /** The server of such an App, once it is there. No agent gets it, and it is in no list. `again`: see `OwnPackage`. */
  async own(app: OwnApp, again?: boolean): Promise<McpServer> {
    this.mustHaveOwn(app);
    const from = this.#programs[app];
    const program = from instanceof OwnPackage ? [process.execPath, await from.program(again)] : from;
    // It may have been removed meanwhile.
    this.mustHaveOwn(app);
    const known = this.#own.get(app);
    const command = program.map((word) => JSON.stringify(word)).join(" ");
    // A newer version takes over once nobody uses the one that runs.
    if (known && (known.info.target === command || known.info.status !== "off")) return known;
    // In the compiled program, `execPath` is this program; the variable makes it run the script it is given. No server
    // the person adds can have a name with a colon, so none is on the same origin.
    const server = new McpServer(`veynode:${app}`, { command, env: { BUN_BE_BUN: "1" } }, () => undefined, {
      isOwn: true,
      idleMs: OWN_IDLE_MS,
    });
    this.#own.set(app, server);
    return server;
  }

  /** The person has it now, or has had it. */
  startOwn(app: OwnApp): void {
    const from = this.#programs[app];
    if (from instanceof OwnPackage) from.want();
  }

  /** It was removed: its program ends, and goes. */
  endOwn(app: OwnApp): void {
    const ended = Promise.resolve(this.#own.get(app)?.close());
    this.#own.delete(app);
    const from = this.#programs[app];
    if (from instanceof OwnPackage) void from.drop(ended);
  }

  /** The person wants its newest version, also where it does not come by itself. */
  async updateOwn(app: OwnApp): Promise<void> {
    this.mustHaveOwn(app);
    const from = this.#programs[app];
    if (!(from instanceof OwnPackage)) throw new Error("This Veynode was not installed, but runs from its source");
    await from.update();
    // The next question starts the new one.
    const before = this.#own.get(app);
    this.#own.delete(app);
    await before?.close();
  }

  ownStates(): Record<OwnApp, OwnAppState> {
    const { git } = this.#programs;
    return { git: git instanceof OwnPackage ? git.state : { is: "ready" } };
  }

  /** Throws when a new server cannot have this name. */
  mustBeFree(name: string): void {
    if (name.toLowerCase() === VEYNODE) throw new Error("Veynode's own server has this name. Choose another");
    if (this.#servers.has(name)) throw new Error(`There is already a server called ${name}`);
  }

  add(name: string, config: McpServerConfig): void {
    this.mustBeFree(name);
    const kept: KeptServer = { ...config, id: crypto.randomUUID() };
    this.#store.set(name, kept);
    this.#servers.set(name, this.#make(name, kept));
    this.#tell("servers");
    // So that the person sees at once whether it works.
    this.#look(name);
  }

  /** Whether it is switched on stays. Its sign-in, and what the person allows its Apps, do while it is the same one. */
  edit({ name, config }: Params<"server/edit">): void {
    const before = this.get(name);
    const { id, switchedOff, shared, signIn } = this.#store.all()[name] ?? {};
    const had = "url" in before.config ? before.config.headers : before.config.env;
    const filled = (pairs: Record<string, string | null>) =>
      Object.fromEntries(
        Object.entries(pairs).map(([key, value]) => {
          const now = value ?? (Object.hasOwn(had, key) ? had[key] : undefined);
          if (now === undefined) throw new Error(`${key} has no value yet. Write one`);
          return [key, now];
        }),
      );
    const next: McpServerConfig =
      "url" in config
        ? { url: config.url, headers: filled(config.headers) }
        : { command: config.command, env: filled(config.env) };
    const isSameService = "url" in next && "url" in before.config && next.url === before.config.url;
    const isSameProgram = "command" in next && "command" in before.config && next.command === before.config.command;
    const kept: KeptServer = {
      ...next,
      id: isSameService || isSameProgram ? id : crypto.randomUUID(),
      switchedOff,
      // The person opened that one to their other computers, and not what is here now.
      ...((isSameService || isSameProgram) && { shared }),
      ...(isSameService && { signIn }),
    };
    this.#store.set(name, kept);
    this.#servers.set(name, this.#make(name, kept));
    void before.close();
    this.#onSignIn(name, "over");
    this.#tell("servers");
    if (!switchedOff) this.#look(name);
  }

  remove(name: string): void {
    const server = this.get(name);
    this.#store.set(name, null);
    this.#servers.delete(name);
    void server.close();
    this.#onSignIn(name, "over");
    this.#tell("servers");
  }

  async connect(name: string): Promise<void> {
    await this.get(name).rest();
    this.#look(name);
  }

  /**
   * Starts it anew, for the agent that changed its code, or the person who wants its newest version. What it has now, or
   * why it does not work.
   */
  async restart(name: string): Promise<Tool[]> {
    const server = this.get(name);
    await server.rest();
    const tools = await server.tools();
    // Agents that were told that it does not work, or of other tools.
    this.#tell("servers");
    return tools;
  }

  switch(name: string, on: boolean): void {
    const server = this.get(name);
    this.#store.change(name, { switchedOff: on ? undefined : true });
    void server.switch(on);
    this.#tell("servers");
    if (on) this.#look(name);
  }

  /** Opens it to the agents on the person's other computers, or closes it. Only the person does. `id`: of the one they mean. */
  share(name: string, on: boolean, id?: string | null): void {
    const server = this.get(name);
    if (id !== undefined && id !== (server.id ?? null))
      throw new Error(`${name} is another server now than the one this was meant for`);
    this.#store.change(name, { shared: on || undefined });
    server.share(on);
  }

  /** The page to sign in on, or null when the person has to give a client first: `needsClient` says so too. */
  async signIn({ name, client }: Params<"server/sign_in">): Promise<string | null> {
    const { signIn } = this.get(name);
    if (!signIn) throw new Error("This server has a key of its own. Remove it, and add it again without that");
    const page = await signIn.begin(client);
    if (page !== null) this.#onSignIn(name, "begun");
    this.#tell("status");
    return page;
  }

  /**
   * Its own, or else the one of the service behind its address. That is asked once for each address, until the node ends.
   * One that was not found is looked for again.
   */
  async logo(name: string): Promise<string | null> {
    const server = this.get(name);
    const { config } = server;
    const own = await server.logo();
    if (own || !("url" in config)) return own;
    const { url } = config;
    const asked = this.#logos.get(url) ?? logoOf(url);
    this.#logos.set(url, asked);
    const logo = await asked;
    if (!logo) this.#logos.delete(url);
    return logo;
  }

  /** The person's browser is back from a sign-in. Anyone could send one here, so only the one that was begun counts. */
  async signedIn(said: URLSearchParams): Promise<Response> {
    const server = this.all().find(({ signIn }) => signIn?.hasBegun(said.get("state")));
    const again = "Go back to Veynode and press Sign in again.";
    if (!server?.signIn) return backPage("This sign-in is over", again, 400);
    try {
      await server.signIn.finish(said);
    } catch (error) {
      console.warn(`The sign-in to ${server.name} failed:`, error);
      this.#onSignIn(server.name, "over");
      return backPage(`Not signed in to ${server.name}`, again, 400);
    }
    this.#onSignIn(server.name, "done");
    // The agents that run were told that it does not work.
    void this.connect(server.name).then(() => this.#tell("servers"));
    return backPage(`Signed in to ${server.name}`, "You can close this and go back to Veynode.");
  }

  close(): Promise<unknown> {
    for (const one of Object.values(this.#programs)) if (one instanceof OwnPackage) one.rest();
    return Promise.all([...this.all(), ...this.#own.values()].map((server) => server.close()));
  }

  #look(name: string): void {
    // What went wrong is in its status.
    this.get(name)
      .tools()
      .catch(() => undefined);
  }

  #make(name: string, config: KeptServer): McpServer {
    const isRemote = "url" in config;
    // The person has a key, and with it no need to sign in.
    const hasKey = isRemote && Object.keys(config.headers).some((header) => header.toLowerCase() === "authorization");
    return new McpServer(name, config, () => this.#tell("status"), {
      id: config.id,
      switchedOff: config.switchedOff,
      shared: config.shared,
      entries: config.entries,
      opens: config.opens,
      brings: config.brings,
      keepEntries: (known) => this.#store.change(name, known),
      logo: config.logo,
      keepLogo: (logo) => this.#store.change(name, { logo }),
      ...(isRemote ? {} : { idleMs: IDLE_MS }),
      ...(isRemote && !hasKey && { signIn: this.#signInTo(name, config.url) }),
    });
  }

  #signInTo(name: string, url: string): SignIn {
    return new SignIn(url, {
      // By this name: the MCP spec has it so, and services that know their apps' addresses allow it.
      back: () => `http://localhost:${this.port}${McpServers.SIGNED_IN}`,
      kept: () => this.#store.all()[name]?.signIn ?? {},
      keep: (signIn) => this.#store.change(name, { signIn }),
    });
  }

  #tell(which: "status" | "servers" | "own"): void {
    for (const listener of this.#listeners) listener(which);
  }
}
