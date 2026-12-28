import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { folderScript, placeInFinder, shellLine, takeFromFinder } from "./mac-finder";

let home: string;
beforeEach(() => void (home = realpathSync(mkdtempSync(join(tmpdir(), "vn-finder-")))));
afterEach(() => rmSync(home, { recursive: true, force: true }));

const service = () => join(home, "Library/Services/Open in Veynode.workflow");

test.skipIf(process.platform !== "darwin")(
  "the Finder's script gives the folder on whole, whatever is in names",
  () => {
    const program = join(home, "it's a <program> & more");
    writeFileSync(program, `#!/bin/sh\nprintf '%s\\n' "$@"\n`, { mode: 0o755 });
    const script = folderScript({ program, words: shellLine(["$HOME", "a  b"]) });
    const { stdout } = Bun.spawnSync(["/bin/sh", "-c", script, "sh", "/a 'folder'  $x"]);
    expect(stdout.toString().split("\n")).toEqual(["$HOME", "a  b", "show", "folder", "/a 'folder'  $x", ""]);
  },
);

test.skipIf(process.platform !== "darwin")("the service of the Finder is a whole one, and goes again", async () => {
  const apps = join(home, "Applications");
  mkdirSync(apps);
  await placeInFinder(apps, { program: "/a & b/<vn>", words: "" });
  for (const name of ["Info.plist", "document.wflow"])
    expect(Bun.spawnSync(["plutil", "-lint", join(service(), "Contents", name)]).exitCode).toBe(0);
  await placeInFinder(apps, { program: "/other", words: "" });
  expect(readFileSync(join(service(), "Contents/document.wflow"), "utf8")).toContain("'/other' show folder");
  await takeFromFinder(apps);
  expect(existsSync(service())).toBe(false);
});
