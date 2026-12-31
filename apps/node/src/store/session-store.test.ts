import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

import { linkTo, type SessionRecord, SessionStore } from "./session-store";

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

test("a whole chat of a session is written with a version that 0.2.13 leaves out, and so does not delete", () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-store-"));
  try {
    const store = new SessionStore(home);
    const record = (id: string, more: Partial<SessionRecord["session"]> = {}): SessionRecord => ({
      session: { id, cwd: home, title: "", status: "idle", createdAt: 1, updatedAt: 1, ...more },
      agentSessionId: null,
      state: { config: [], commands: [], usage: null },
    });
    const versionOf = (id: string) =>
      JSON.parse(readFileSync(join(home, "sessions", id, "session.json"), "utf8")).version;
    store.save(record("host"));
    store.save(record("side", { parentSessionId: "host" }));
    store.save(record("whole", { parentSessionId: "host", full: true }));
    store.save({ ...record("tabs"), isSidebar: true });
    expect(["host", "side", "whole", "tabs"].map(versionOf)).toEqual([1, 1, 3, 2]);
    expect(
      store
        .all()
        .map(({ session }) => session.id)
        .sort(),
    ).toEqual(["host", "side", "tabs", "whole"]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("the agent receives absolute file paths even with a relative data directory", () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-relative-"));
  try {
    const store = new SessionStore(relative(process.cwd(), home));
    expect(store.filesOf("chat")).toBe(resolve(home, "files", "chat"));
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
