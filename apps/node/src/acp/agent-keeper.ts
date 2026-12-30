import { join } from "node:path";

import { meetingPlace, reach, reachOrStart } from "../bench/host";
import { isWindows } from "../programs";
import { HOST_VERSION, type HostMessage, type HostRequest } from "./agent-host";
import type { AgentProcess, Command } from "./agent-process";

/** An agent that can go on without this node. */
export type KeptProcess = AgentProcess & {
  key: string;
  /** Nothing comes from it any more once this resolves. All that came before is in `output`. */
  pause: () => Promise<void>;
  /** Leaves it to the next node, which gets `state`. */
  hold: (state: string) => Promise<void>;
  /** All that it said meanwhile comes now. */
  go: () => void;
};

const STOPPED = "The process that keeps the agents has stopped";
/** The host says how an agent ended a moment after its output has ended. */
const KILLED_MS = 2000;

/** On Windows it is a `.json`, and `agents.json` has the agents that the person added: each would replace the other. */
export const agentPlace = (windows = isWindows) => meetingPlace(windows ? "agent-host" : "agents", windows);

/** The agents of this node, which run in a process of their own: see agent-host.ts. */
export class AgentKeeper {
  readonly #path: string;
  readonly #command: string[];
  /** One after the other: else each would start a host. */
  #meeting: Promise<unknown> = Promise.resolve();

  /** `command`: what starts the host. It gets the path where they meet as well. */
  constructor(home: string, command: string[]) {
    this.#path = join(home, agentPlace());
    this.#command = command;
  }

  async start(command: Command): Promise<KeptProcess> {
    const meeting = this.#meeting.then(() => reachOrStart(this.#path, HOST_VERSION, this.#command, "The agents"));
    this.#meeting = meeting.catch(() => {});
    const key = crypto.randomUUID();
    const { process, ask } = connect(await meeting, key);
    await ask({ do: "start", key, ...command });
    return process;
  }

  /** One that another node has held, with its state. Undefined: it is not there any more. */
  async take(key: string): Promise<{ process: KeptProcess; state: string } | undefined> {
    const socket = await reach(this.#path, HOST_VERSION);
    if (!socket) return undefined;
    const { process, ask } = connect(socket, key);
    const said = await ask({ do: "take", key });
    if ("state" in said && said.state !== null) return { process, state: said.state };
    socket.close();
    return undefined;
  }
}

function connect(socket: WebSocket, key: string) {
  const tell = (request: HostRequest): boolean => {
    const isOpen = socket.readyState === WebSocket.OPEN;
    if (isOpen) socket.send(JSON.stringify(request));
    return isOpen;
  };
  const { promise: exited, resolve: exit } = Promise.withResolvers<void>();
  let words = "";
  let killed = false;
  let asked: ReturnType<typeof Promise.withResolvers<HostMessage>> | undefined;
  let output!: ReadableStreamDefaultController<Uint8Array>;
  let isOver = false;
  let isHeld = false;
  const over = () => {
    if (isOver) return;
    isOver = true;
    asked?.reject(new Error(STOPPED));
    output.close();
    exit();
  };
  const ask = (request: HostRequest): Promise<HostMessage> => {
    asked = Promise.withResolvers();
    if (!tell(request)) asked.reject(new Error(STOPPED));
    return asked.promise;
  };
  const process: KeptProcess = {
    key,
    exited,
    input: new WritableStream({
      write(chunk) {
        if (!isHeld && socket.readyState === WebSocket.OPEN) socket.send(chunk as Uint8Array<ArrayBuffer>);
      },
    }),
    output: new ReadableStream({ start: (controller) => void (output = controller) }),
    lastWords: () => Promise.resolve(words),
    async killed() {
      await Promise.race([exited, Bun.sleep(KILLED_MS)]);
      return killed;
    },
    async end(how) {
      // It is somebody else's now.
      if (isHeld) return over();
      if (tell({ do: "end", how })) await exited;
    },
    pause: async () => void (await ask({ do: "pause" })),
    async hold(state) {
      await ask({ do: "hold", state });
      isHeld = true;
      socket.close();
    },
    go: () => void tell({ do: "go" }),
  };
  socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
    if (typeof data !== "string") return void (isOver || output.enqueue(new Uint8Array(data)));
    const message = JSON.parse(data) as HostMessage;
    if ("ended" in message) {
      words = message.ended;
      killed = message.killed === true;
      over();
      socket.close();
    } else if ("failed" in message) {
      asked?.reject(new Error(message.failed));
      socket.close();
    } else asked?.resolve(message);
  };
  // While it is held the connection above it goes on until the node ends.
  socket.onclose = () => isHeld || over();
  return { process, ask };
}
