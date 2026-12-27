import type { AppResult, AppTool } from "@veynode/protocol";

/** A page that has the App open. `ask`: has it run a tool there. Its answer comes with `answer`. */
export type AppPageOpen = {
  ask: (call: {
    call: string;
    sessionId: string;
    appId: string;
    tool: string;
    arguments: Record<string, unknown>;
  }) => void;
};
type Waiting = { page: AppPageOpen; appId: string; done: (result: AppResult) => void; fail: (why: string) => void };

/** The page itself gives the App 30 seconds. */
const LONGEST_MS = 35_000;

/**
 * The Apps of a chat that run in some page now and have tools in themselves: an App may be open on several devices, and
 * each is one of its own. Nothing of this is kept: with the page it is gone.
 */
export class OpenApps {
  readonly #sessionId: string;
  /** By App. The page where the person used it last is the last. */
  readonly #pages = new Map<string, Map<AppPageOpen, AppTool[]>>();
  readonly #waiting = new Map<string, Waiting>();

  constructor(sessionId: string) {
    this.#sessionId = sessionId;
  }

  /** What the App has in this page now. None: it has ended there. */
  set(appId: string, page: AppPageOpen, tools: AppTool[]): void {
    const pages = this.#pages.get(appId) ?? new Map<AppPageOpen, AppTool[]>();
    pages.delete(page);
    if (tools.length > 0) pages.set(page, tools);
    else this.#fail((one) => one.page === page && one.appId === appId);
    if (pages.size > 0) this.#pages.set(appId, pages);
    else this.#pages.delete(appId);
  }

  /** The App goes on in another chat. */
  give(appId: string, to: OpenApps): void {
    const pages = this.#pages.get(appId);
    if (!pages) return;
    for (const [page, tools] of pages) to.set(appId, page, tools);
    this.#pages.delete(appId);
  }

  /** The page is gone. */
  leave(page: AppPageOpen): void {
    for (const appId of [...this.#pages.keys()]) this.set(appId, page, []);
    this.#fail((one) => one.page === page);
  }

  /** By App, what the agent can use. */
  get all(): { appId: string; tools: AppTool[] }[] {
    return [...this.#pages].map(([appId, pages]) => ({ appId, tools: [...pages.values()].at(-1)! }));
  }

  /** Has the App run it, where the person used it last. */
  call(appId: string, tool: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<AppResult> {
    signal?.throwIfAborted();
    const page = [...(this.#pages.get(appId)?.keys() ?? [])].at(-1);
    if (!page) throw new Error("The App is not open any more");
    const call = crypto.randomUUID();
    return new Promise<AppResult>((resolve, reject) => {
      const end = () => {
        clearTimeout(late);
        signal?.removeEventListener("abort", stopped);
        this.#waiting.delete(call);
      };
      const fail = (why: string) => {
        end();
        reject(new Error(why));
      };
      const stopped = () => fail("The person has stopped this");
      const late = setTimeout(() => fail("The App has not answered. It may still be doing it"), LONGEST_MS);
      signal?.addEventListener("abort", stopped, { once: true });
      const done = (result: AppResult) => {
        end();
        resolve(result);
      };
      this.#waiting.set(call, { page, appId, done, fail });
      page.ask({ call, sessionId: this.#sessionId, appId, tool, arguments: args });
    });
  }

  /** Only of the page that was asked. */
  answer(page: AppPageOpen, call: string, said: { result: AppResult } | { error: string }): void {
    const one = this.#waiting.get(call);
    if (one?.page !== page) return;
    if ("result" in said) one.done(said.result);
    else one.fail(said.error);
  }

  #fail(which: (one: Waiting) => boolean): void {
    for (const one of [...this.#waiting.values()]) if (which(one)) one.fail("The App was closed");
  }
}
