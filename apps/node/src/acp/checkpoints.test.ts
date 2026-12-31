import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Checkpoints } from "./checkpoints";

async function project(run: (history: Checkpoints, root: string, file: string, added: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), "checkpoints-"));
  try {
    expect(Bun.spawnSync(["git", "init", "-q"], { cwd: root }).exitCode).toBe(0);
    const file = join(root, "sum.ts");
    writeFileSync(file, "draft");
    await run(new Checkpoints(), root, file, join(root, "new.ts"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("restoring across turns preserves a preexisting draft, removes creations and brings back deletions", () =>
  project(async (h, root, file, added) => {
    await h.begin(root, 1);
    writeFileSync(file, "first");
    writeFileSync(added, "test");
    await h.finish();
    await h.begin(root, 5);
    unlinkSync(file);
    await h.finish();
    const plan = h.preview(1)!;
    expect(plan.files).toHaveLength(2);
    h.cut(root, 1, plan.id);
    expect(readFileSync(file, "utf8")).toBe("draft");
    expect(existsSync(added)).toBe(false);
    expect(h.preview(1)).toBeNull();
  }));

test("a later edit blocks the whole restore before writing anything", () =>
  project(async (h, root, file, added) => {
    await h.begin(root, 1);
    writeFileSync(file, "first");
    writeFileSync(added, "test");
    await h.finish();
    const plan = h.preview(1)!;
    writeFileSync(added, "mine");
    expect(() => h.cut(root, 1, plan.id)).toThrow("changed");
    expect(readFileSync(file, "utf8")).toBe("first");
    expect(readFileSync(added, "utf8")).toBe("mine");
    h.cut(root, 1);
    expect(readFileSync(file, "utf8")).toBe("first");
  }));

test("a preview expires on the next turn and cannot restore a different prompt", () =>
  project(async (h, root, file) => {
    await h.begin(root, 1);
    writeFileSync(file, "first");
    await h.finish();
    const stale = h.preview(1)!;
    await h.begin(root, 3);
    writeFileSync(file, "second");
    await h.finish();
    expect(() => h.cut(root, 1, stale.id)).toThrow("expired");
    expect(() => h.cut(root, 1, h.preview(3)!.id)).toThrow("expired");
    expect(readFileSync(file, "utf8")).toBe("second");
  }));

test("a saved checkpoint survives a restart only for the same log and reports excluded files", () =>
  project(async (_, root, file) => {
    const disk = { path: join(root, ".git", "history"), anchor: () => "one" };
    const history = new Checkpoints(disk);
    await history.begin(root, 1);
    writeFileSync(file, "changed");
    writeFileSync(join(root, ".env"), "private");
    writeFileSync(join(root, "large"), Buffer.alloc(1024 * 1024 + 1));
    await history.finish();
    expect(new Checkpoints({ ...disk, anchor: () => "another" }).preview(1)).toBeNull();
    const back = new Checkpoints(disk);
    const plan = back.preview(1)!;
    expect(plan.skipped?.sort()).toEqual([".env", "large"]);
    expect(readFileSync(disk.path, "utf8")).not.toContain(Buffer.from("private").toString("base64"));
    back.cut(root, 1, plan.id);
    expect(readFileSync(file, "utf8")).toBe("draft");
    expect(readFileSync(join(root, ".env"), "utf8")).toBe("private");
    expect(new Checkpoints(disk).preview(1)).toBeNull();
  }));

test("a shortened exclusion list keeps covered changes across turns without guessing about hidden paths", () =>
  project(async (_, root, file) => {
    const disk = { path: join(root, ".git", "history"), anchor: () => "same" };
    const h = new Checkpoints(disk);
    for (let i = 0; i < 101; i++) writeFileSync(join(root, `z${i}.key`), "private");
    const hidden = join(root, "zz.txt");
    writeFileSync(hidden, Buffer.alloc(1024 * 1024 + 1));
    await h.begin(root, 1);
    writeFileSync(file, "one");
    await h.finish();
    writeFileSync(hidden, "between");
    await h.begin(root, 3);
    writeFileSync(file, "two");
    writeFileSync(hidden, "latest");
    await h.finish();
    const back = new Checkpoints(disk);
    const plan = back.preview(1)!;
    expect(plan.omitted).toBe(true);
    expect(plan.skipped).toHaveLength(100);
    expect(plan.files).toEqual([{ path: "sum.ts", remove: false }]);
    back.cut(root, 1, plan.id);
    expect(readFileSync(file, "utf8")).toBe("draft");
    expect(readFileSync(hidden, "utf8")).toBe("latest");
  }));
