import type { Session } from "@veynode/protocol";

/** What was pressed in it. */
type Pressed = "open" | "new" | "quit";

/** What the chats do, in the words of the tray: who waits for the person comes first. */
function trayWords(sessions: Session[]): string {
  const chats = sessions.filter(({ parentSessionId }) => parentSessionId === undefined);
  const waiting = chats.filter(({ status }) => status === "waiting").length;
  const working = chats.filter(({ status, background }) => status === "running" || (status === "idle" && background));
  const count = (many: number) => `${many} ${many === 1 ? "chat" : "chats"}`;
  const words = [
    ...(waiting > 0 ? [`${count(waiting)} waiting for you`] : []),
    ...(working.length > 0 ? [`${count(working.length)} at work`] : []),
  ];
  return words.join(", ") || "No chat at work";
}

/** One that has run for so long did not fail to start. */
const RAN_MS = 60_000;
/** So often in a row it may end soon after its start, before it is left alone. */
const MOST_FAILS = 3;

/**
 * Veynode beside the clock of Windows, or in the menu bar of a Mac, also while its window is closed:
 * `scripts/build-tray.ts` and `scripts/build-mac-apps.ts` draw it.
 * When its program ends by itself, another one comes.
 */
export class Tray {
  readonly #command: string[];
  readonly #onPressed: (pressed: Pressed) => void;
  readonly #againMs: number;
  #child: Bun.Subprocess<"pipe", "pipe", "ignore">;
  #words = "";
  #fails = 0;
  #again: Timer | undefined;
  #isClosed = false;

  constructor(command: string[], onPressed: (pressed: Pressed) => void, againMs = 5_000) {
    this.#command = command;
    this.#onPressed = onPressed;
    this.#againMs = againMs;
    this.#child = this.#start();
  }

  #start(): Bun.Subprocess<"pipe", "pipe", "ignore"> {
    const begun = Date.now();
    // It ends with its input, and so also with a node that was killed.
    const child = Bun.spawn(this.#command, { stdin: "pipe", stdout: "pipe", stderr: "ignore", windowsHide: true });
    void this.#hear(child.stdout)
      .catch(console.error)
      .then(() => this.#ended(Date.now() - begun));
    return child;
  }

  /** Its output is over, and so is it. */
  #ended(ranMs: number): void {
    if (this.#isClosed) return;
    this.#fails = ranMs < RAN_MS ? this.#fails + 1 : 1;
    if (this.#fails >= MOST_FAILS)
      return console.error("Veynode's icon in the tray ends again and again: it stays away");
    this.#again = setTimeout(() => {
      this.#child = this.#start();
      this.#write();
    }, this.#againMs);
  }

  async #hear(output: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<void> {
    let rest = "";
    const decoder = new TextDecoder();
    for await (const bytes of output) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split(/\r?\n/);
      rest = lines.pop()!;
      for (const line of lines) this.#onPressed(line as Pressed);
    }
  }

  tell(sessions: Session[]): void {
    const words = trayWords(sessions);
    if (words === this.#words) return;
    this.#words = words;
    this.#write();
  }

  #write(): void {
    if (this.#words === "") return;
    void this.#child.stdin.write(`${this.#words}\n`);
    void this.#child.stdin.flush();
  }

  close(): void {
    this.#isClosed = true;
    clearTimeout(this.#again);
    void this.#child.stdin.end();
  }
}
