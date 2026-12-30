import type { Watching } from "./terminal";

/** What every message of screen-relay has before what is in it, with that one's length at the end. */
const HEAD = 20;
/** Of those a page sends, only what says that a picture was drawn is for the program. */
const ACK = 2;

type Page = { send: (message: Uint8Array) => void; closed: (taken: boolean) => void };

/** The messages that are whole by now, and what is left. */
export function messagesIn(bytes: Uint8Array): { messages: Uint8Array[]; rest: Uint8Array } {
  const messages: Uint8Array[] = [];
  let at = 0;
  while (bytes.length - at >= HEAD) {
    const end = at + HEAD + new DataView(bytes.buffer, bytes.byteOffset + at + 16, 4).getUint32(0);
    if (end > bytes.length) break;
    messages.push(bytes.subarray(at, end));
    at = end;
  }
  return { messages, rest: bytes.subarray(at) };
}

/**
 * The video of one window, by the program `window-video` of a Mac. `started`: whether it has a picture. Once it had one,
 * the page hears when it ends by itself, as when the window has another size.
 */
export function recordWindow(command: string[], page: Page): { watching: Watching; started: Promise<boolean> } {
  const started = Promise.withResolvers<boolean>();
  let left = false;
  const child = Bun.spawn(command, { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  const read = async () => {
    let pending: Uint8Array = new Uint8Array(0);
    let shown = false;
    for await (const chunk of child.stdout) {
      const { messages, rest } = messagesIn(Buffer.concat([pending, chunk]));
      pending = rest;
      if (left) break;
      for (const message of messages) page.send(message);
      if (messages.length === 0) continue;
      shown = true;
      started.resolve(true);
    }
    started.resolve(false);
    if (shown && !left) page.closed(true);
  };
  void read().catch(() => started.resolve(false));
  const watching: Watching = {
    type: (message) => {
      const own = new Uint8Array(message);
      if (left || own[5] !== ACK) return;
      try {
        void child.stdin.write(own);
        void child.stdin.flush();
      } catch {
        // It has just ended.
      }
    },
    ack: () => {},
    resize: () => {},
    leave: () => {
      left = true;
      child.kill();
    },
  };
  return { watching, started: started.promise };
}
