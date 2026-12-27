import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AgentKeeper, type KeptProcess } from "./agent-keeper";

/** More than Bun keeps for a socket whose other end does not read, and an answer behind it. */
const MANY = 40;
const AGENT = `
const line = "x".repeat(1_000_000) + "\\n";
for (let i = 0; i < ${MANY}; i++) await Bun.write(Bun.stdout, line);
await Bun.write(Bun.stdout, "done\\n");
await Bun.stdin.text();
`;

let home: string;
let keeper: AgentKeeper;
let agent: KeptProcess;
beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "veynode-agents-"));
  writeFileSync(join(home, "agent.ts"), AGENT);
  keeper = new AgentKeeper(home, [process.execPath, join(import.meta.dir, "../main.ts"), "agents"]);
  agent = await keeper.start({ command: [process.execPath, join(home, "agent.ts")], cwd: home, env: process.env });
});
afterEach(async () => {
  await agent.end("hangs");
  rmSync(home, { recursive: true, force: true });
});

/** All that comes from it until it is done, or is held. */
async function read({ output }: KeptProcess, hear: (length: number) => void): Promise<void> {
  const reader = output.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    hear(next.value.length);
    if (Buffer.from(next.value).subarray(-5).toString() === "done\n") break;
  }
  // Not cancelled: it still has to say that it has ended.
  reader.releaseLock();
}

test("nothing of an agent is lost that says more than a busy node reads", async () => {
  // The node does something else meanwhile, and its socket fills.
  Bun.sleepSync(1000);
  let length = 0;
  await read(agent, (more) => (length += more));
  expect(length).toBe(MANY * 1_000_001 + 5);
});

test("nothing of it is lost between two nodes either", async () => {
  let length = 0;
  const hear = (more: number) => (length += more);
  void read(agent, hear);
  await agent.pause();
  await agent.hold("state");
  agent = (await keeper.take(agent.key))!.process;
  agent.go();
  Bun.sleepSync(1000);
  await read(agent, hear);
  expect(length).toBe(MANY * 1_000_001 + 5);
});
