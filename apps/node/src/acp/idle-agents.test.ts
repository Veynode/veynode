import { expect, test } from "bun:test";

import { IdleAgents, memoryLimit, mostIdle } from "./idle-agents";

const GB = 1024 ** 3;

test("the memory is that of the computer, or the least a group above Veynode allows", () => {
  const of = (files: Record<string, string>) => memoryLimit((file) => files[file], 8 * GB);
  expect(of({})).toBe(8 * GB);
  expect(
    of({
      "/proc/self/cgroup": "0::/user.slice/user-1000.slice/vn.service\n",
      "/sys/fs/cgroup/user.slice/user-1000.slice/vn.service/memory.max": "max\n",
      "/sys/fs/cgroup/user.slice/user-1000.slice/memory.max": `${2 * GB}\n`,
    }),
  ).toBe(2 * GB);
  expect(
    of({
      "/proc/self/cgroup": "5:cpu:/a\n4:memory:/user.slice/user-1000.slice\n",
      "/sys/fs/cgroup/memory/user.slice/user-1000.slice/memory.limit_in_bytes": `${GB}\n`,
      "/sys/fs/cgroup/memory/user.slice/memory.limit_in_bytes": "9223372036854771712\n",
    }),
  ).toBe(GB);
});

test("a small computer keeps one idle agent, and ends the one idle longest", () => {
  expect([mostIdle(2 * GB), mostIdle(3.8 * GB), mostIdle(8 * GB)]).toEqual([1, 1, 3]);
  const ended: string[] = [];
  const idle = new IdleAgents(1);
  for (const id of ["a", "b"]) idle.add(id, () => ended.push(id));
  expect(ended).toEqual(["a"]);
});
