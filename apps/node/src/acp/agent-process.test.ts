import { expect, test } from "bun:test";

import { startAgent } from "./agent-process";

const agent = (script: string) =>
  startAgent({ command: [process.execPath, "-e", script], cwd: import.meta.dir, env: process.env });

test.skipIf(process.platform === "win32")("an agent that the system kills is told from one that we end", async () => {
  const killed = agent('process.kill(process.pid, "SIGKILL")');
  await killed.exited;
  // Told to end only after it is gone, as when its connection closes.
  await killed.end();
  expect(await killed.killed()).toBe(true);

  const hung = agent("setInterval(() => {}, 1000)");
  await hung.end("hangs");
  expect(await hung.killed()).toBe(false);
});
