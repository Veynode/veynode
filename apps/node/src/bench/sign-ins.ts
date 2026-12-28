import { signInPageIn } from "./sign-in-page";
import type { Bench } from "../bench";

/** So much of the end of what was printed is looked through. */
const MOST_TEXT = 16 * 1024;
/** A program prints its address and code in a few pieces. */
const QUIET_MS = 300;
/** How often it is asked whether the command is over. */
const OVER_MS = 1500;
/** Such a page is not good for longer. */
const LONGEST_MS = 15 * 60_000;

type Heard = {
  text: string;
  decoder: TextDecoder;
  end: number;
  cols: number;
  quiet?: Timer | undefined;
  over?: Timer | undefined;
};

/**
 * Hears in the terminals of a session when a command wants the person to sign in on a page, and tells its bench, until
 * the command is over. Nothing in the person's shell is changed for that.
 */
export class SignIns {
  readonly #bench: Bench;
  /** Whether the shell waits for a command, so that none runs. */
  readonly #isAtPrompt: (terminal: string) => Promise<boolean | undefined>;
  readonly #heard = new Map<string, Heard>();

  constructor(bench: Bench, isAtPrompt: (terminal: string) => Promise<boolean | undefined>) {
    this.#bench = bench;
    this.#isAtPrompt = isAtPrompt;
  }

  /** Each page that shows the terminal hears the same: what one had already is left out. */
  hear(terminal: string, { position, cols, bytes }: { position: number; cols: number; bytes: Uint8Array }): void {
    let one = this.#heard.get(terminal);
    if (!one) this.#heard.set(terminal, (one = { text: "", decoder: new TextDecoder(), end: 0, cols }));
    // The position is where these bytes end.
    if (position <= one.end) return;
    const added = bytes.subarray(Math.max(0, bytes.length - (position - one.end)));
    one.text = (one.text + one.decoder.decode(added, { stream: true })).slice(-MOST_TEXT);
    one.end = position;
    one.cols = cols;
    if (one.quiet || (!one.over && !one.text.includes("https://"))) return;
    const heard = one;
    one.quiet = setTimeout(() => {
      heard.quiet = undefined;
      void this.#look(terminal, heard).catch(() => {});
    }, QUIET_MS);
  }

  forget(terminal: string): void {
    const one = this.#heard.get(terminal);
    if (!one) return;
    clearTimeout(one.quiet);
    this.#heard.delete(terminal);
    this.#end(terminal, one);
  }

  async #look(terminal: string, one: Heard): Promise<void> {
    const { end } = one;
    const page = signInPageIn(one.text, one.cols);
    if (!page) return this.#end(terminal, one);
    // Such as the output of `cat`, or what is there from before.
    if (!one.over && !(await this.#runs(terminal))) {
      // Or the next command would seem to ask for it.
      if (one.end === end) one.text = "";
      return;
    }
    if (this.#heard.get(terminal) !== one) return;
    this.#bench.setSignIn(terminal, page);
    if (one.over) return;
    const since = performance.now();
    const ask = () => {
      one.over = setTimeout(async () => {
        const isOver = await this.#isAtPrompt(terminal).catch(() => true);
        if (one.over === undefined) return;
        if (isOver === false && performance.now() - since < LONGEST_MS) return ask();
        // The next command says it anew.
        one.text = "";
        this.#end(terminal, one);
      }, OVER_MS);
    };
    ask();
  }

  /** Asked twice: a shell starts programs of its own before it shows its prompt. */
  async #runs(terminal: string): Promise<boolean> {
    if ((await this.#isAtPrompt(terminal)) !== false) return false;
    await Bun.sleep(QUIET_MS);
    return (await this.#isAtPrompt(terminal)) === false;
  }

  #end(terminal: string, one: Heard): void {
    clearTimeout(one.over);
    one.over = undefined;
    this.#bench.setSignIn(terminal, undefined);
  }
}
