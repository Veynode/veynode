import { LOCKED, type Method, type NodeMessage, type Params, type Results, speaksWith } from "@veynode/protocol";

import type { Here } from "./background";

export type News = Extract<NodeMessage, { event: string }>;
/** Asks the node that runs on this computer, as a page of it does. `hear`: what it tells everybody until it answers. */
export type AskNode = <M extends Method>(
  method: M,
  params: Params<M>,
  hear?: (news: News) => void,
) => Promise<Results[M]>;

/** A connection to the node that runs on this computer, as a page of it has one. */
export type NodeLink = {
  hello: Extract<News, { event: "hello" }>;
  ask: <M extends Method>(method: M, params: Params<M>) => Promise<Results[M]>;
  /** What it tells from now on. */
  hear: (listener: (news: News) => void) => void;
  /** Fails once the connection is gone, and never else. */
  lost: Promise<never>;
  close: () => void;
};

/** So long another computer has to say hello: over the relay it may never. */
const HELLO_MS = 15_000;

/** Another computer of the account: the node here passes the connection on to its node. */
export type Far = { id: string; name: string };

/**
 * Only once it was found there: whoever else listens on the port is not told the key. `isAnyVersion`: also one that this
 * program does not speak with otherwise, for what was never asked in other words.
 */
export const connectNode = ({ port, origin, key }: Here, isAnyVersion = false, far?: Far): Promise<NodeLink> =>
  new Promise((resolve, reject) => {
    const asked = new Map<number, { resolve: (result: never) => void; reject: (error: Error) => void }>();
    const listeners: ((news: News) => void)[] = [];
    let last = 0;
    let fail: (error: Error) => void;
    const lost = new Promise<never>((_, rejectLost) => (fail = rejectLost));
    // Nobody may be waiting for it.
    lost.catch(() => {});
    let waited: Timer | undefined;
    const begin = (isKeyInAddress = false) => {
      const said = new URLSearchParams({ ...(isKeyInAddress && { key }), ...(far && { computer: far.id }) }).toString();
      const query = said && `?${said}`;
      const headers = { origin, authorization: `Bearer ${key}` };
      const socket = new WebSocket(`ws://127.0.0.1:${port}/link${query}`, { headers } as unknown as string[]);
      const ask: NodeLink["ask"] = (method, params) =>
        new Promise<never>((resolve, reject) => {
          if (socket.readyState !== WebSocket.OPEN) return reject(new Error("Veynode has stopped"));
          asked.set(++last, { resolve, reject });
          socket.send(JSON.stringify({ id: last, method, params }));
        });
      socket.onclose = ({ code }) => {
        // Versions up to 0.2.0-beta.27 look for it in the address only.
        if (code === LOCKED && !isKeyInAddress) return begin(true);
        clearTimeout(waited);
        const error = new Error(
          far ? `The connection to ${far.name} is gone. What was asked there may go on` : "Veynode has stopped",
        );
        reject(error);
        for (const one of asked.values()) one.reject(error);
        fail(error);
      };
      socket.onmessage = ({ data }: MessageEvent<string>) => {
        const message = JSON.parse(data) as NodeMessage;
        if (!("event" in message)) {
          const one = asked.get(message.id);
          asked.delete(message.id);
          if ("error" in message) one?.reject(new Error(message.error));
          else one?.resolve(message.result as never);
        } else if (message.event !== "hello") for (const listener of listeners) listener(message);
        else if (isAnyVersion || speaksWith(message)) {
          clearTimeout(waited);
          resolve({
            hello: message,
            ask,
            hear: (listener) => void listeners.push(listener),
            lost,
            close: () => socket.close(),
          });
        } else {
          reject(
            new Error(
              far
                ? `${far.name} has another version of Veynode, and one of the two has to be updated`
                : "Another version of Veynode runs here, which this one cannot speak with. Start this one: vn restart",
            ),
          );
          socket.close();
        }
      };
      clearTimeout(waited);
      if (far)
        waited = setTimeout(() => {
          reject(new Error(`${far.name} does not answer`));
          socket.close();
        }, HELLO_MS);
    };
    begin();
  });

/** One request, on a connection of its own. */
export const askNode =
  (here: Here, isAnyVersion = false): AskNode =>
  async (method, params, hear) => {
    const link = await connectNode(here, isAnyVersion);
    if (hear) link.hear(hear);
    return await link.ask(method, params).finally(link.close);
  };
