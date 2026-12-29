import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { linkTo } from "./session-store";

test("linkTo links a file, names a folder as one, and rejects a missing path", () => {
  const dir = mkdtempSync(join(tmpdir(), "veynode-link-"));
  try {
    const file = join(dir, "notes.md");
    const folder = join(dir, "src");
    writeFileSync(file, "hello");
    mkdirSync(folder);
    expect(linkTo(file)).toMatchObject({ type: "resource_link", name: "notes.md", size: 5 });
    expect(() => linkTo(folder)).toThrow("src is a folder");
    expect(() => linkTo(join(dir, "gone.md"))).toThrow("gone.md is not there any more");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
