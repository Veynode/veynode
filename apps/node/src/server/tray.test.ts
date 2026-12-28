import { expect, spyOn, test } from "bun:test";
import type { Session } from "@veynode/protocol";

import { isWindows } from "../programs";
import { Tray } from "./tray";

/** Says what it was told last, as if that had been pressed, and ends. */
const ONCE = ["/bin/sh", "-c", 'read -r words; echo "$words"'];

test.skipIf(isWindows)("an icon that has ended comes again with its words, but not without end", async () => {
  const errors = spyOn(console, "error").mockImplementation(() => {});
  const heard: string[] = [];
  const over = Promise.withResolvers<void>();
  errors.mockImplementation(() => over.resolve());
  const tray = new Tray(ONCE, (pressed) => heard.push(pressed), 1);
  tray.tell([{ id: "1", status: "waiting" } as Session]);
  await over.promise;
  expect(heard).toEqual(Array(3).fill("1 chat waiting for you"));
  tray.close();
  errors.mockRestore();
});
