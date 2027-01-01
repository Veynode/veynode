import { packFrame, packOutput, readFrame } from "@veynode/protocol";
import type { ServerWebSocket } from "bun";

import { hearCtrlC } from "../programs";
import { serveAt } from "./host";
import { type Command, type Grid, type Ran, Terminal, type Watching } from "./terminal";

/**
 * A node ends a host of another version, and the shells in it, and starts its own. So raise it when one would take what
 * the other says for something else, and only then: a request it does not know, a host answers with nothing.
 * `version` and `stop` themselves stay as they are.
 */
export const HOST_VERSION = 1;

/** With an `id` it is answered. What is typed comes as a frame, with the channel of the `watch`. */
export type HostRequest = { id?: number } & (
  | ({ do: "watch"; channel: number; terminal: string; cwd: string; after: number; isForCommands?: boolean } & Grid)
  | ({ do: "resize"; channel: number } & Grid)
  | { do: "ack"; channel: number; bytes: number }
  | { do: "leave"; channel: number }
  | { do: "restart"; terminal: string; cwd: string }
  | { do: "read"; terminal: string }
  | { do: "asks"; terminal: string }
  | { do: "reader"; terminal: string }
  | { do: "busy" }
  | { do: "enter"; terminal: string; secret: string; askedAt: number }
  /** The next three are for a terminal of an agent. */
  | ({ do: "run"; terminal: string } & Command)
  | { do: "ran"; terminal: string; from?: number | undefined }
  | { do: "type"; terminal: string; text: string }
  | { do: "end"; terminal: string }
  /** Ends every other. */
  | { do: "keep"; terminals: string[] }
  | { do: "stop" }
);
/**
 * `output`: null when no page has shown the terminal yet, so there is no shell. `askedAt`: null when nothing in it waits
 * for what it does not show. `reader`: the shell, null when it is surely not at its prompt. `ran`: null when no command
 * ran there, or the host that ran it is gone.
 */
type HostAnswer = {
  ended?: boolean;
  title?: string;
  titles?: Record<string, string>;
  output?: string | null;
  askedAt?: number | null;
  reader?: number | null;
  entered?: boolean;
  busy?: string[];
  isRun?: true;
  ran?: Ran | null;
  typed?: ReturnType<Terminal["typeIn"]>;
};
/** What is printed comes as a frame. `ended` in an answer: how the terminal is, elsewhere: which one it is. */
export type HostMessage =
  | { version: number }
  | ({ id: number; error?: string } & HostAnswer)
  | { ended: string }
  | { terminal: string; title: string };

const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;

type Client = ServerWebSocket<Map<number, Watching>>;

/**
 * Runs the terminals in a process of their own, so that they go on when the node restarts. The node starts it and
 * speaks to it at `path`: see host.ts. It ends by itself when no shell runs and no page shows one.
 */
export function hostTerminals(path: string): void {
  hearCtrlC();
  const terminals = new Map<string, Terminal>();
  const clients = new Set<Client>();
  const say = (client: Client, message: HostMessage) => void client.send(JSON.stringify(message));

  const terminalOf = (id: string, cwd: string) => {
    const terminal =
      terminals.get(id) ??
      new Terminal(
        cwd,
        () => clients.forEach((client) => say(client, { ended: id })),
        undefined,
        undefined,
        (title) => clients.forEach((client) => say(client, { terminal: id, title })),
      );
    terminals.set(id, terminal);
    return terminal;
  };
  const end = (id: string) => {
    terminals.get(id)?.end();
    terminals.delete(id);
  };
  function answer(request: HostRequest, client: Client): HostAnswer {
    const channels = client.data;
    switch (request.do) {
      case "watch": {
        const { channel, terminal, cwd, after, cols, rows } = request;
        const one = terminalOf(terminal, cwd);
        if (request.isForCommands) one.isForCommands = true;
        const watching = one.watch(
          after,
          { cols, rows },
          (output) => void client.send(packFrame(channel, packOutput(output))),
        );
        channels.set(channel, watching);
        return { ended: one.ended, title: one.title ?? "" };
      }
      case "resize":
        channels.get(request.channel)?.resize({ cols: request.cols, rows: request.rows });
        return {};
      case "ack":
        channels.get(request.channel)?.ack(request.bytes);
        return {};
      case "leave":
        channels.get(request.channel)?.leave();
        channels.delete(request.channel);
        return {};
      case "restart":
        terminalOf(request.terminal, request.cwd).restart();
        return {};
      case "read":
        return { output: terminals.get(request.terminal)?.read() ?? null };
      case "asks":
        return { askedAt: terminals.get(request.terminal)?.asksAt ?? null };
      case "reader":
        return { reader: terminals.get(request.terminal)?.reader ?? null };
      case "busy":
        return { busy: [...terminals].flatMap(([id, { isBusy }]) => (isBusy ? [id] : [])) };
      case "enter":
        return { entered: terminals.get(request.terminal)?.enter(request.secret, request.askedAt) ?? false };
      case "run":
        terminalOf(request.terminal, request.cwd).run(request);
        return { isRun: true };
      case "ran":
        return { ran: terminals.get(request.terminal)?.ran(request.from) ?? null };
      case "type":
        return { typed: terminals.get(request.terminal)?.typeIn(request.text) ?? "over" };
      case "end":
        end(request.terminal);
        return {};
      case "keep": {
        for (const id of [...terminals.keys()]) if (!request.terminals.includes(id)) end(id);
        const titles: Record<string, string> = {};
        for (const [id, { title }] of terminals) if (title !== undefined) titles[id] = title;
        return { titles };
      }
      case "stop":
        return host.stop();
    }
  }

  const host = serveAt<Map<number, Watching>>(path, {
    version: HOST_VERSION,
    most: MAX_MESSAGE_BYTES,
    begin: () => new Map(),
    onMessage(client, message) {
      clients.add(client);
      if (typeof message !== "string") {
        const { channel, payload } = readFrame(message);
        return client.data.get(channel)?.type(payload);
      }
      const request = JSON.parse(message) as HostRequest;
      const { id } = request;
      try {
        const result = answer(request, client);
        if (id !== undefined) say(client, { id, ...result });
      } catch (error) {
        if (id !== undefined) say(client, { id, error: error instanceof Error ? error.message : String(error) });
      }
    },
    onClose(client) {
      clients.delete(client);
      for (const watching of client.data.values()) watching.leave();
      host.check();
    },
    isNeeded: () =>
      [...terminals.values()].some(({ running }) => running) || [...clients].some(({ data }) => data.size > 0),
    onStop: () => {
      for (const id of [...terminals.keys()]) end(id);
    },
  });
}
