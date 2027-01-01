/** What the commands of `bun run trial` and the trial itself know of each other, and how both ask its node. */
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { NodeMessage, Session } from "../packages/protocol/src/index";

const START_MS = 60_000;

/** What a trial that is ready tells in `trial.json` of its folder. `says`: what was written last in a chat. */
export type Told = {
  root: string;
  pid: number;
  address: string;
  folder: string;
  /** How often its node was started. */
  starts: number;
  chats: { id: string; title: string; says: string }[];
};

const fileIn = (folder: string) => join(folder, "trial.json");
export const toldOf = (folder: string): Told | undefined =>
  existsSync(fileIn(folder)) ? (JSON.parse(readFileSync(fileIn(folder), "utf8")) as Told) : undefined;
export const touchedAt = (folder: string): number => statSync(fileIn(folder)).mtimeMs;
export const tell = (told: Told): void => {
  writeFileSync(`${fileIn(told.folder)}.new`, JSON.stringify(told));
  renameSync(`${fileIn(told.folder)}.new`, fileIn(told.folder));
};

export async function until(isSo: () => boolean | Promise<boolean>, what: string): Promise<void> {
  for (const end = Date.now() + START_MS; !(await isSo()); await Bun.sleep(100))
    if (Date.now() > end) throw new Error(`${what} is not there after a minute`);
}

export type Link = Awaited<ReturnType<typeof connectTo>>;

/** Asks the node as the web app does. */
export async function connectTo(address: string) {
  const headers = { origin: address };
  const socket = new WebSocket(`${address.replace("http", "ws")}/link`, { headers } as unknown as string[]);
  const waiting = new Map<number, { done: (result: never) => void; failed: (error: Error) => void }>();
  const sessions = new Map<string, Session>();
  const hello = Promise.withResolvers<void>();
  socket.onmessage = ({ data }) => {
    if (typeof data !== "string") return;
    const message = JSON.parse(data) as NodeMessage;
    if ("event" in message) {
      if (message.event === "session") sessions.set(message.session.id, message.session);
      if (message.event !== "hello") return;
      for (const session of message.sessions) sessions.set(session.id, session);
      return hello.resolve();
    }
    const asked = waiting.get(message.id);
    if ("error" in message) asked?.failed(new Error(message.error));
    else asked?.done(message.result as never);
  };
  socket.onclose = socket.onerror = () => hello.reject(new Error(`No node answers at ${address}`));
  await hello.promise;
  let last = 0;
  const ask = <T>(method: string, params: object) =>
    new Promise<T>((done, failed) => {
      waiting.set(++last, { done, failed });
      socket.send(JSON.stringify({ id: last, method, params }));
    });
  return { ask, sessions: () => [...sessions.values()], close: () => socket.close() };
}

export const writeTo = (ask: Link["ask"], sessionId: string, text: string): Promise<unknown> =>
  ask("session/prompt", { sessionId, prompt: [{ type: "text", text }], id: crypto.randomUUID() });
