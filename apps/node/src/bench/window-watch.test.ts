import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Desktop } from "./desktop";
import { messagesIn } from "./window-watch";

const message = (length: number) => {
  const one = new Uint8Array(20 + length).fill(7);
  new DataView(one.buffer).setUint32(16, length);
  return one;
};

test("what the program writes is taken apart into whole messages", () => {
  const all = Buffer.concat([message(3), message(5)]);
  const first = messagesIn(all.subarray(0, 30));
  expect(first.messages).toEqual([all.subarray(0, 23)]);
  const then = messagesIn(Buffer.concat([first.rest, all.subarray(30)]));
  expect(then.messages.map(({ length }) => length)).toEqual([25]);
  expect(then.rest).toHaveLength(0);
});

test("who watches an agent gets its window, and is told to open anew once that is another one", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-watch-"));
  const desktop = new Desktop(home, () => undefined, undefined, { hands: ["agent-desktop"] });
  let at = "w-1";
  desktop.agentsWindow = async () => at;
  const closed = Promise.withResolvers<boolean>();
  const page = { send: () => {}, closed: closed.resolve };
  const { opened } = desktop.watch(false, page, { agent: "a", comesBack: true });
  expect(await opened).toEqual({ window: "w-1", stills: true });
  at = "w-2";
  desktop.follow();
  expect(await closed.promise).toBe(true);
  desktop.stop();
  rmSync(home, { recursive: true, force: true });
});
