import type { SessionRecord } from "../store/session-store";
import type { Around } from "./base-session";
import { QuietSession } from "./quiet-session";

/** A shell that has a line in the list, and a bench beside it. */
export class TerminalSession extends QuietSession {
  readonly #agents: Around["agents"];
  readonly #defaultTitle: string;

  /** `first`: typed into it once its shell is there. */
  constructor(around: Around, record: SessionRecord, first?: string) {
    super(around, record, {
      id: `terminal-${record.session.id}`,
      first,
      onTitle: (title) => this.#onTitle(title),
      onReturn: () => this.#onReturn(),
    });
    this.#agents = around.agents;
    this.#defaultTitle = record.session.title;
    if (record.session.installs?.runs) void this.#goOn();
  }

  /** Runs the line that installs the agent. */
  async install(line: string): Promise<void> {
    await this.terminals.runMain(line);
    this.#follow();
  }

  /** Updates the session's title from the terminal unless the person named it or it has a fixed purpose. */
  #onTitle(raw: string): void {
    if (this.over || this.record.renamed || this.session.installs || this.session.signsInTo) return;
    const title = raw || this.#defaultTitle;
    if (!title || title === this.session.title) return;
    this.setSession({ title });
  }

  /** Once the agent is there, whatever runs here does not install it. */
  #onReturn(): void {
    const { installs } = this.session;
    if (installs && this.#agents.find(installs.agent)?.installed?.() !== true) this.#follow();
  }

  /** The node stopped while it was installed, and the terminal went on, unless the computer stopped too. */
  async #goOn(): Promise<void> {
    const printed = await this.terminals.read(this.terminals.main!.id).catch(() => undefined);
    if (printed === undefined) this.#onOver();
    else await this.#untilOver();
  }

  /** Something runs in a terminal that is there to install an agent. When it is over the agent may be there. */
  #follow(): void {
    const { installs } = this.session;
    if (!installs || installs.runs) return;
    this.setSession({ installs: { ...installs, runs: true } });
    void this.#untilOver();
  }

  async #untilOver(): Promise<void> {
    await this.terminals.isOver(this.terminals.main!.id, () => !this.over).catch(() => false);
    this.#onOver();
  }

  #onOver(): void {
    // The next node goes on with it.
    if (this.over) return;
    this.setSession({ installs: { ...this.session.installs!, runs: undefined } });
    this.#agents.lookAgain();
  }
}
