import { type AgentCapabilities, type AnyMessage, methods, RequestError, type Stream } from "@agentclientprotocol/sdk";
import type { QuotaStatusResponse } from "@agentclientprotocol/sdk/unstable";

import { USED_UP } from "./failures";

/** Asks the agent itself something that is not in ACP. */
export type Ask = (method: string) => Promise<unknown>;

/**
 * What an agent can do, but does not say over ACP: its bridge says it there in its place, so that nothing above the
 * connection has to know which agent it is.
 */
export type Bridge = {
  /** Whether the agent is one for this bridge, by what it says it can do. Without this it is. */
  fits?: (capabilities: AgentCapabilities) => boolean;
  /** Answers `quota/status`. */
  quota: (ask: Ask) => Promise<QuotaStatusResponse>;
  /** The limit that a turn failed at, when the agent only said that it failed. */
  limit?: (ask: Ask) => Promise<{ resetsAt?: string } | undefined>;
};

type Id = string | number | null;

const FAILED = -32603;
/** The library of ACP counts its own requests in numbers. */
const OURS = "veynode-bridge-";

/** The agent's messages, with what its bridge adds. What the agent has come to do itself is left to it. */
export function bridged({ writable, readable }: Stream, { fits = () => true, quota, limit }: Bridge): Stream {
  let opening: unknown;
  let isFit = false;
  let answersQuota = false;
  let asks = 0;
  const waiting = new Map<Id, ReturnType<typeof Promise.withResolvers<unknown>>>();
  const prompts = new Set<Id>();
  let say: (message: AnyMessage) => void = () => {};
  let tell: (message: AnyMessage) => void = () => {};

  const ask: Ask = (method) => {
    const id = `${OURS}${asks++}`;
    const answer = Promise.withResolvers<unknown>();
    waiting.set(id, answer);
    say({ jsonrpc: "2.0", id, method, params: {} });
    return answer.promise;
  };
  const answer = async (id: Id) => {
    const said = await quota(ask).then(
      (result) => ({ result }),
      (error: unknown) => ({
        error: { code: FAILED, message: error instanceof Error ? error.message : String(error) },
      }),
    );
    tell({ jsonrpc: "2.0", id, ...said });
  };
  const explain = async (failed: AnyMessage & { error: { message: string; data?: unknown } }) => {
    const reached = await limit?.(ask).catch(() => undefined);
    const { error } = failed;
    const data = { ...(error.data as object | undefined), ...reached };
    tell(reached ? { ...failed, error: { ...error, code: USED_UP, data } } : failed);
  };

  const asked = new TransformStream<AnyMessage, AnyMessage>({
    start(controller) {
      say = (message) => controller.enqueue(message);
    },
    transform(message, controller) {
      if ("method" in message && "id" in message) {
        if (message.method === methods.agent.initialize) opening = message.id;
        if (answersQuota && message.method === "quota/status") return void answer(message.id);
        if (isFit && limit && message.method === methods.agent.session.prompt) prompts.add(message.id);
      }
      controller.enqueue(message);
    },
  });
  const told = new TransformStream<AnyMessage, AnyMessage>({
    start(controller) {
      tell = (message) => {
        try {
          controller.enqueue(message);
        } catch {
          // The agent has ended meanwhile, and nobody waits for it.
        }
      };
    },
    transform(message, controller) {
      if ("method" in message) return controller.enqueue(message);
      const { id } = message;
      const waits = waiting.get(id);
      if (waits) {
        waiting.delete(id);
        if ("error" in message) waits.reject(new RequestError(message.error.code, message.error.message));
        else waits.resolve(message.result);
        return;
      }
      if (prompts.delete(id) && "error" in message && message.error.code === FAILED) return void explain(message);
      if (opening === undefined || !("result" in message) || id !== opening) return controller.enqueue(message);
      opening = undefined;
      const result = message.result as { agentCapabilities?: AgentCapabilities & { quota?: unknown } };
      isFit = fits(result.agentCapabilities ?? {});
      answersQuota = isFit && !result.agentCapabilities?.quota;
      const agentCapabilities = { ...result.agentCapabilities, ...(answersQuota && { quota: {} }) };
      controller.enqueue({ ...message, result: { ...result, agentCapabilities } });
    },
  });
  // Whoever writes or reads here hears of an error too.
  asked.readable.pipeTo(writable).catch(() => {});
  return { writable: asked.writable, readable: readable.pipeThrough(told) };
}
