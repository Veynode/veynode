import { type AnyMessage, RequestError } from "@agentclientprotocol/sdk";
import { expect, test } from "bun:test";

import { bridged } from "./bridge";
import { failureOf } from "./failures";

/** An agent that says what it can do, and echoes every other request. */
async function talk(agentCapabilities: object, quota: () => Promise<{ pools: [] }>) {
  const { writable, readable } = new TransformStream<AnyMessage, AnyMessage>({
    transform(message, controller) {
      const { id = null, method } = message as { id?: number; method: string };
      const result = method === "initialize" ? { protocolVersion: 1, agentCapabilities } : { heard: method };
      controller.enqueue({ jsonrpc: "2.0", id, result });
    },
  });
  const stream = bridged({ writable, readable }, { quota });
  const [writer, reader] = [stream.writable.getWriter(), stream.readable.getReader()];
  const ask = async (id: number, method: string) => {
    void writer.write({ jsonrpc: "2.0", id, method, params: {} });
    return (await reader.read()).value;
  };
  return {
    opened: await ask(0, "initialize"),
    other: await ask(1, "session/new"),
    quota: await ask(2, "quota/status"),
  };
}

test("a bridge says and answers what the agent does not, and the rest goes to the agent", async () => {
  const said = await talk({ loadSession: true }, async () => ({ pools: [] }));
  expect(said.opened).toMatchObject({ result: { agentCapabilities: { loadSession: true, quota: {} } } });
  expect(said.other).toMatchObject({ id: 1, result: { heard: "session/new" } });
  expect(said.quota).toEqual({ jsonrpc: "2.0", id: 2, result: { pools: [] } });
});

test("what goes wrong in a bridge is the answer to the request", async () => {
  const said = await talk({}, () => Promise.reject(new Error("Not signed in")));
  expect(said.quota).toMatchObject({ id: 2, error: { message: "Not signed in" } });
});

test("an agent that has come to answer itself is asked itself", async () => {
  const said = await talk({ quota: {} }, () => Promise.reject(new Error("The bridge was asked")));
  expect(said.quota).toMatchObject({ id: 2, result: { heard: "quota/status" } });
});

/** What comes of a turn that fails, with an agent that can be asked `_left` for the time its limit is over. */
async function fail(left: { resetsAt?: string } | null, fits = true) {
  const { writable, readable } = new TransformStream<AnyMessage, AnyMessage>({
    transform(message, controller) {
      const { id = null, method } = message as { id?: number; method: string };
      if (method === "initialize") controller.enqueue({ jsonrpc: "2.0", id, result: { agentCapabilities: {} } });
      else if (method === "_left" && left) controller.enqueue({ jsonrpc: "2.0", id, result: left });
      else
        controller.enqueue({
          jsonrpc: "2.0",
          id,
          error: { code: -32603, message: "Failed", data: { details: "429" } },
        });
    },
  });
  const stream = bridged(
    { writable, readable },
    {
      fits: () => fits,
      quota: async () => ({ pools: [] }),
      limit: async (ask) => (await ask("_left")) as { resetsAt?: string },
    },
  );
  const [writer, reader] = [stream.writable.getWriter(), stream.readable.getReader()];
  void writer.write({ jsonrpc: "2.0", id: 0, method: "initialize", params: {} });
  await reader.read();
  void writer.write({ jsonrpc: "2.0", id: 1, method: "session/prompt", params: {} });
  const { value } = await reader.read();
  const { id, error } = value as { id: number; error: { code: number; message: string; data: unknown } };
  expect(id).toBe(1);
  return failureOf(new RequestError(error.code, error.message, error.data), "GLM");
}

test("a turn that failed at a limit says so, and when that is over", async () => {
  const resetsAt = "2026-12-27T12:00:00.000Z";
  expect(await fail({ resetsAt })).toEqual({
    kind: "limit",
    agent: "GLM",
    words: "429",
    resetsAt: Date.parse(resetsAt),
  });
});

test("a turn stays failed as it did when the agent knows of no limit, or is not one for the bridge", async () => {
  expect(await fail(null)).toMatchObject({ kind: "other", words: "429" });
  expect(await fail({}, false)).toMatchObject({ kind: "other", words: "429" });
});
