import { expect, test } from "bun:test";

import { conversationOf, LocalServers, portsOfLsof, portsOfProc, taskOfOutput, tasksOfLsof } from "./local-servers";

test("reads which ports are listened on, the lowest of each process", () => {
  expect([...portsOfLsof("p12\nf3\nn*:9229\nf4\nn127.0.0.1:8787\np15\nf5\nn[::1]:5173\n")]).toEqual([
    [12, 8787],
    [15, 5173],
  ]);
  const proc = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 4242 1
   1: 0100007F:1436 0100007F:1435 01 00000000:00000000 00:00000000 00000000  1000        0 4243 1`;
  expect([...portsOfProc(proc)]).toEqual([["4242", 5173]]);
});

test("knows the conversation and the background command a program is of", () => {
  expect(conversationOf(" HOME=/Users/a CLAUDE_CODE_SESSION_ID=dd54-12 TERM=x")).toBe("dd54-12");
  expect(conversationOf("HOME=/a\0CODEX_THREAD_ID=0199-ab\0")).toBe("0199-ab");
  expect(conversationOf("OLD_CODEX_THREAD_ID=1")).toBeUndefined();
  expect(taskOfOutput("/private/tmp/claude-501/x/tasks/bh52.output")).toBe("bh52");
  expect(taskOfOutput("/tmp/vite.log")).toBeUndefined();
});

test("asks about a process once, and again about one that has been gone", async () => {
  let ports = new Map([[7, 5173]]);
  const asked: number[][] = [];
  const servers = new LocalServers({
    listening: async () => ports,
    about: async (pids) => {
      asked.push(pids);
      return new Map(pids.map((pid) => [pid, { conversation: "c", command: "vite" }]));
    },
  });
  await servers.look();
  expect(await servers.look()).toEqual([{ pid: 7, port: 5173, conversation: "c", command: "vite" }]);
  ports = new Map();
  await servers.look();
  ports = new Map([[7, 5173]]);
  await servers.look();
  expect(asked).toEqual([[7], [7]]);
});

test("takes the background command closest to a server", () => {
  // Listed by number, so the outer one comes first.
  const printed = "p10\nf1\nn/tmp/tasks/outer.output\np30\nf1\nn/tmp/tasks/inner.output\np40\nf1\nn/tmp/server.log\n";
  const nearestTask = tasksOfLsof(printed);
  expect(nearestTask([40, 30, 20, 10])).toBe("inner");
  expect(nearestTask([50, 20, 10])).toBe("outer");
  expect(nearestTask([60, 70])).toBeUndefined();
});
