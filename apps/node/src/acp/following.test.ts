import { expect, jest, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Following } from "./following";
import { Log } from "./log";
import type { AgentSession } from "./session";

test("a chat that nobody has open is not read again while it is on its way elsewhere", async () => {
  const folder = mkdtempSync(join(tmpdir(), "veynode-following-"));
  jest.useFakeTimers();
  try {
    let reads = 0;
    const history = { updates: async () => (reads++, []) };
    const elsewhere = async () => ({ changedAt: 1, isOpen: true, works: false });
    const chat = {
      ...{
        session: { id: "one", cwd: "/shop" },
        events: new Log(join(folder, "one")),
        isUnread: false,
        hearsAll: false,
      },
      toFollow: { id: "of-agent", agent: { id: "claude", elsewhere } },
      ...{ withoutSecrets: (all: unknown) => all, catchUp: () => {}, setElsewhere: () => {} },
    } as unknown as AgentSession;
    const following = new Following(history, () => []);
    await following.catchUp(chat);
    // Its folder is packed meanwhile.
    jest.advanceTimersByTime(5000);
    await following.catchUp(chat);
    following.close();
    expect(reads).toBe(1);
  } finally {
    jest.useRealTimers();
    rmSync(folder, { recursive: true, force: true });
  }
});
