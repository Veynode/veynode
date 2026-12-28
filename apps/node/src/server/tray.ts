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

/**
 * Veynode beside the clock of Windows, or in the menu bar of a Mac, also while its window is closed:
 * `scripts/build-tray.ts` and `scripts/build-mac-apps.ts` draw it.
 */
export class Tray {
  readonly #child: Bun.Subprocess<"pipe", "pipe", "ignore">;
  #words = "";

  constructor(command: string[], onPressed: (pressed: Pressed) => void) {
    // It ends with its input, and so also with a node that was killed.
    this.#child = Bun.spawn(command, { stdin: "pipe", stdout: "pipe", stderr: "ignore", windowsHide: true });
    void this.#hear(onPressed).catch(console.error);
  }

  async #hear(onPressed: (pressed: Pressed) => void): Promise<void> {
    let rest = "";
    const decoder = new TextDecoder();
    for await (const bytes of this.#child.stdout) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split(/\r?\n/);
      rest = lines.pop()!;
      for (const line of lines) onPressed(line as Pressed);
    }
  }

  tell(sessions: Session[]): void {
    const words = trayWords(sessions);
    if (words === this.#words) return;
    this.#words = words;
    void this.#child.stdin.write(`${words}\n`);
    void this.#child.stdin.flush();
  }

  close(): void {
    void this.#child.stdin.end();
  }
}
