import type { NodeMessage, ToldIcons } from "@veynode/protocol";

import type { Draft } from "../acp/drafts";
import type { Watching } from "../bench/terminal";
import type { AppPageOpen } from "../mcp/open-apps";
import { isWindows } from "../programs";
import type { giveLocalhost } from "./localhosts";

/** What this computer runs. */
export const SYSTEM = isWindows ? "windows" : process.platform === "darwin" ? "mac" : "linux";

/** What one browser has open, the terminals by channel, and the session it is about to start. */
export type Browser = {
  /** Since when. */
  open: Map<string, number>;
  /** Of those, whose log it does without: see `session/pause`. */
  paused: Set<string>;
  channels: Map<number, Watching>;
  draft?: Draft;
  /** What it looks for in the chats. */
  search?: AbortController | undefined;
  /** The same in one chat, by its id: a side chat may be searched beside its own. */
  finds?: Map<string, AbortController>;
  /** It is not on this computer, but on another one, whose node serves the sandbox to it at this port. 0: none does. */
  remote?: { port: number; device: string };
  /** `toldAs` of the last `hello` that this page had. */
  since?: string;
  /** The icons it was told, on another computer. */
  icons?: ToldIcons | undefined;
  /** The window of another computer wants to hear of the chats on this connection: see `notices/set`. */
  notices?: { done: boolean } | undefined;
  /** See `notices/attend`. */
  attendedAt?: number | undefined;
  /** The same, also once they have left it. */
  usedAt?: number | undefined;
  /** The chat whose pages it has itself: see `web/host`. */
  hosts?: string | undefined;
  /** All that comes as bytes from this node is for that: see `localhost/give`. */
  tunnel?: Awaited<ReturnType<typeof giveLocalhost>> | undefined;
  /** It has Apps open that have tools in themselves: see `app/tools`. */
  page?: AppPageOpen | undefined;
};

/** A browser's socket here, or its stream from another computer. */
export type Socket = {
  data: Browser;
  /** `packs`, `mayWait`: as with a `Stream`. On this computer nothing is packed, and nothing waits. */
  send(message: string | Uint8Array, packs?: boolean, mayWait?: boolean): unknown;
  close(code?: number, reason?: string): void;
  /** Sends something long, which the rest may overtake, its messages in this order. Not needed on this computer. */
  aside?: (...messages: (string | Uint8Array)[]) => void;
};

export const send = (socket: Socket, message: NodeMessage) => void socket.send(JSON.stringify(message));
