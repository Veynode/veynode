import { closeSync } from "node:fs";
import { connect, type NetConnectOpts } from "node:net";

import { ended, isWindows } from "../../programs";
import { NotAllowed } from "./allow";
import { whatIsMissing } from "./libraries";

export type Fields = Record<string, unknown>;
type Said = {
  id?: number;
  method?: string;
  params?: Fields;
  result?: Fields;
  error?: { message: string };
  sessionId?: string;
};
export type BrowserEvent = { method: string; params: Fields; sessionId: string | undefined };

/** A browser that does not even answer has this long. */
const START_MS = 20_000;
const END_MS = 3_000;
/** What it said last comes at once after its end, unless something that it started still has its errors open. */
const LAST_WORDS_MS = 1_000;

/** Speaks the Chrome DevTools Protocol with a browser, whichever way that goes there. */
export abstract class BrowserLink {
  readonly #waiting = new Map<number, { resolve: (result: Fields) => void; reject: (error: Error) => void }>();
  readonly #onEvent: (event: BrowserEvent) => void;
  #id = 0;
  isOver = false;

  constructor(onEvent: (event: BrowserEvent) => void) {
    this.#onEvent = onEvent;
  }

  protected abstract put(text: string): void;
  abstract end(): Promise<void>;

  send(method: string, params: Fields = {}, sessionId?: string): Promise<Fields> {
    if (this.isOver) return Promise.reject(new Error("The browser has ended"));
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject });
      this.put(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  /** No answer comes any more. */
  protected finish(): void {
    this.isOver = true;
    for (const { reject } of this.#waiting.values()) reject(new Error("The browser has ended"));
    this.#waiting.clear();
  }

  protected take(text: string): void {
    const { id, method, params = {}, result, error, sessionId } = JSON.parse(text) as Said;
    if (id === undefined) return void (method && this.#onEvent({ method, params, sessionId }));
    const waiting = this.#waiting.get(id);
    this.#waiting.delete(id);
    if (error) waiting?.reject(new Error(error.message));
    else waiting?.resolve(result ?? {});
  }
}

/**
 * One that this node has started, each message with a zero after it. That goes through two pipes that it has as its files
 * 3 and 4: through a port, any program of this computer could.
 */
export class BrowserProcess extends BrowserLink {
  readonly #child: Bun.Subprocess;
  readonly #to: { write: (text: string) => void; end: () => void };
  readonly #program: string;
  #said = "";
  /** It says nothing more. */
  readonly #silent: Promise<void>;

  /** `onEnd`: it has ended, by `end` or by itself. */
  constructor(command: string[], onEvent: (event: BrowserEvent) => void, onEnd: () => void) {
    super(onEvent);
    // It would be Node.js and no browser with the first one.
    const { ELECTRON_RUN_AS_NODE: _, NODE_OPTIONS: __, ...env } = process.env;
    const isSet = Promise.withResolvers<void>();
    const child = Bun.spawn(command, {
      env,
      stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"],
      // On a busy computer Bun tells of a quick end while it still starts the program, before the fields below are set,
      // and does what was queued then, too.
      onExit: () =>
        void isSet.promise.then(() => {
          this.#end();
          onEnd();
        }),
    });
    this.#child = child;
    this.#program = command[0]!;
    const [, , , to, from] = child.stdio as unknown as number[];
    this.#to = writerOf(to!);
    void this.#hear(from!);
    const decoder = new TextDecoder();
    const hear = (bytes: Uint8Array) => void (this.#said = (this.#said + decoder.decode(bytes)).slice(-4000));
    const errors = child.stderr as ReadableStream<Uint8Array>;
    this.#silent = errors.pipeTo(new WritableStream({ write: hear })).catch(() => {});
    isSet.resolve();
  }

  get pid(): number {
    return this.#child.pid;
  }

  /** Resolves when it answers. */
  async start(): Promise<void> {
    const late = setTimeout(() => this.#child.kill("SIGKILL"), START_MS);
    try {
      await this.send("Browser.getVersion");
    } catch (error) {
      // Its end is often known before its last words are read, and they say why.
      await Promise.race([this.#silent, Bun.sleep(LAST_WORDS_MS)]);
      if (/SUID sandbox helper binary was found|No usable sandbox/.test(this.#said))
        throw new NotAllowed("Linux does not let the browser protect itself from the pages", { cause: error });
      const missing = await whatIsMissing(this.#program, this.#said);
      if (missing) throw missing;
      throw new Error(whyNot(this.#said) ?? "The browser of that computer does not start", { cause: error });
    } finally {
      clearTimeout(late);
    }
  }

  protected put(text: string): void {
    this.#to.write(`${text}\0`);
  }

  /** Lets it write what it has to keep, such as cookies. */
  async end(): Promise<void> {
    if (this.isOver) return;
    void this.send("Browser.close").catch(() => {});
    await ended(this.#child, END_MS);
  }

  #end(): void {
    if (this.isOver) return;
    this.finish();
    this.#to.end();
  }

  async #hear(from: number): Promise<void> {
    const decoder = new TextDecoder();
    let parts: Uint8Array[] = [];
    try {
      for await (const chunk of isWindows ? pipeOf(from) : Bun.file(from).stream()) {
        let start = 0;
        for (let end = chunk.indexOf(0); end >= 0; end = chunk.indexOf(0, start)) {
          const last = chunk.subarray(start, end);
          this.take(decoder.decode(parts.length > 0 ? Buffer.concat([...parts, last]) : last));
          parts = [];
          start = end + 1;
        }
        if (start < chunk.length) parts.push(chunk.slice(start));
      }
    } catch {
      // It ends with the browser.
    } finally {
      try {
        // A handle of Windows is not a number of a file, and its pipe has closed it.
        if (!isWindows) closeSync(from);
      } catch {
        // The stream has closed it.
      }
    }
  }
}

/** On Windows what a child gives for its pipes are handles, which only `node:net` takes. */
function pipeOf(handle: number) {
  // It ends with the browser, which the process says itself.
  return connect({ fd: handle } as unknown as NetConnectOpts).on("error", () => {});
}

function writerOf(to: number): { write: (text: string) => void; end: () => void } {
  if (isWindows) {
    const pipe = pipeOf(to);
    return { write: (text) => void pipe.write(text), end: () => void pipe.destroy() };
  }
  const file = Bun.file(to).writer();
  return {
    write: (text) => {
      void file.write(text);
      void file.flush();
    },
    end: () => void Promise.resolve(file.end()).catch(() => {}),
  };
}

/** What a browser prints when Linux does not let it start, in words that help. */
function whyNot(said: string): string | undefined {
  if (/Running as root without/.test(said))
    return "The browser does not run as root. Start Veynode as another user there";
  return undefined;
}
