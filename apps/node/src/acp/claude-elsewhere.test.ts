import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { claudeElsewhere } from "./claude-elsewhere";

const root = realpathSync(mkdtempSync(join(tmpdir(), "veynode-elsewhere-")));
afterAll(() => rmSync(root, { recursive: true, force: true }));

test("a session in a terminal is told apart by whether it works, asks the person or rests", async () => {
  const log = join(root, "projects", root.replace(/[^a-zA-Z0-9]/g, "-"));
  mkdirSync(log, { recursive: true });
  mkdirSync(join(root, "sessions"));
  writeFileSync(join(log, "s1.jsonl"), "");
  const at = async (status: string, entrypoint = "cli") => {
    const said = { pid: process.pid, sessionId: "s1", entrypoint, status };
    writeFileSync(join(root, "sessions", `${process.pid}.json`), JSON.stringify(said));
    const { isOpen, works, asks } = (await claudeElsewhere("s1", root, root))!;
    return { isOpen, works, asks };
  };
  expect(await at("busy")).toEqual({ isOpen: true, works: true, asks: false });
  expect(await at("waiting")).toEqual({ isOpen: true, works: true, asks: true });
  expect(await at("idle")).toEqual({ isOpen: true, works: false, asks: false });
  expect(await at("busy", "sdk-ts")).toEqual({ isOpen: false, works: false, asks: false });
});
