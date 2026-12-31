import {
  chmodSync,
  existsSync,
  lstatSync,
  realpathSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";

import { z } from "zod";
import { readJson, replaceFile } from "../store/json-file";
import { projectPaths } from "../bench/files";

type File = { bytes: Buffer; mode: number };
type Snapshot = { files: Map<string, File | null>; outside: string[] };
type Change = { path: string; before: File | undefined; after: File | undefined };
type Turn = { seq: number; changes: Change[]; skipped: string[]; omitted: number };
const safePath = (path: string) =>
  !path.includes("\0") &&
  !/[\\:\uFFFD]/.test(path) &&
  path.split("/").every((part) => part && part !== "." && part !== ".." && part.toLowerCase() !== ".git");
const savedFile = z
  .object({
    mode: z.number().int().min(0).max(0o777),
    bytes: z.string().transform((text) => Buffer.from(text, "base64")),
  })
  .optional();
const saved = z.object({
  root: z.string(),
  anchor: z.string(),
  turns: z
    .array(
      z.object({
        seq: z.number().int(),
        skipped: z.array(z.string()),
        omitted: z.number().int().nonnegative(),
        changes: z.array(
          z
            .object({ path: z.string().refine(safePath), before: savedFile, after: savedFile })
            .transform(({ path, before, after }) => ({ path, before, after })),
        ),
      }),
    )
    .max(12),
});
const MB = 1024 * 1024;
const same = (a?: File, b?: File) => a === b || (!!a && !!b && a.mode === b.mode && a.bytes.equals(b.bytes));

/** Bounded and best effort. A file too large to save must never look like a new file to remove. */
async function snapshot(root: string): Promise<Snapshot | undefined> {
  const paths = await projectPaths(root);
  if (!paths) return;
  const files = new Map<string, File | null>();
  let total = 0;
  // Git lists untracked and tracked files separately. A stable order keeps the boundary
  // independent of staging. Retain just enough of the tail for the preview and its overflow flag.
  paths.sort();
  const candidates = paths.slice(0, 5000);
  const outside = paths.slice(5000, 5101);
  for (let i = 0; i < candidates.length; i += 32) {
    await Promise.all(
      candidates.slice(i, i + 32).map(async (path) => {
        if (!safePath(path)) throw new Error("Invalid path");
        const full = join(root, path);
        const info = await lstat(full).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
        });
        if (!info) return;
        files.set(path, null);
        if (
          /(^|\/)(\.env(?:\..*)?|[^/]+\.(?:pem|key))$/i.test(path) ||
          !info.isFile() ||
          info.nlink !== 1 ||
          info.size > MB ||
          (await realpath(full)) !== full
        )
          return;
        if (total + info.size > 32 * MB) return;
        total += info.size;
        files.set(path, { bytes: await readFile(full), mode: info.mode & 0o777 });
      }),
    );
  }
  return { files, outside };
}

function check(root: string, path: string, expected?: File) {
  const full = join(root, path);
  const info = lstatSync(full, { throwIfNoEntry: false });
  if (
    realpathSync(dirname(full)) !== dirname(full) ||
    (expected
      ? !info?.isFile() ||
        info.nlink !== 1 ||
        info.size !== expected.bytes.length ||
        (info.mode & 0o777) !== expected.mode ||
        !readFileSync(full).equals(expected.bytes)
      : info !== undefined)
  )
    throw new Error(`${path} changed since this turn. Keep files or resolve the change first.`);
}

function apply(root: string, { path, before, after }: Change) {
  check(root, path, after);
  const full = join(root, path);
  if (!before) return unlinkSync(full);
  // A short write (for example a full disk) must not truncate the working copy.
  const temp = join(dirname(full), `.veynode-${crypto.randomUUID()}`);
  try {
    writeFileSync(temp, before.bytes, { flag: "wx", mode: before.mode });
    chmodSync(temp, before.mode);
    check(root, path, after);
    renameSync(temp, full);
  } finally {
    if (lstatSync(temp, { throwIfNoEntry: false })) unlinkSync(temp);
  }
}

/** Local history only. Neither the index nor Git history is touched. */
export class Checkpoints {
  #root = "";
  #pending: { seq: number; snapshot: Snapshot } | undefined;
  #turns: Turn[] = [];
  #previews = new Map<number, string>();

  constructor(private readonly disk?: { path: string; anchor: () => string }) {
    if (!disk) return;
    try {
      const data = saved.safeParse(readJson(disk.path));
      if (data.success && data.data.anchor === disk.anchor()) {
        this.#root = data.data.root;
        this.#turns = data.data.turns;
      }
    } catch (error) {
      console.warn("Could not read local file history", error);
    }
  }

  #save() {
    if (!this.disk || !existsSync(dirname(this.disk.path))) return;
    const pack = (file?: File) => file && { mode: file.mode, bytes: file.bytes.toString("base64") };
    try {
      const turns = this.#turns.map(({ seq, skipped, omitted, changes }) => ({
        seq,
        skipped,
        omitted,
        changes: changes.map(({ path, before, after }) => ({ path, before: pack(before), after: pack(after) })),
      }));
      replaceFile(this.disk.path, JSON.stringify({ root: this.#root, anchor: this.disk.anchor(), turns }));
    } catch (error) {
      console.warn("Could not save local file history", error);
    }
  }

  async begin(cwd: string, seq: number) {
    this.#pending = undefined;
    try {
      const root = await realpath(cwd);
      if (this.#root !== root) this.#turns = [];
      this.#root = root;
      const initial = await snapshot(root);
      if (initial) this.#pending = { seq, snapshot: initial };
    } catch {
      /* A checkpoint must never prevent a prompt. */
    }
    if (!this.#pending) {
      this.#turns = [];
      this.#save();
    }
  }

  async finish() {
    const pending = this.#pending;
    if (!pending) return;
    const { seq } = pending;
    const now = await snapshot(this.#root).catch(() => undefined);
    this.#pending = undefined;
    if (!now) {
      this.#turns = [];
      this.#save();
      return;
    }
    const changes: Change[] = [];
    const initial = pending.snapshot;
    // An insertion or deletion can shift the boundary. Never interpret an unscanned
    // file as absent, even in a previous turn of the same history.
    const outside = [...new Set([...initial.outside, ...now.outside])].sort();
    const limit = outside[0];
    const skipped = new Set(outside);
    for (const path of new Set([...initial.files.keys(), ...now.files.keys()])) {
      if (limit !== undefined && path >= limit) {
        skipped.add(path);
        continue;
      }
      const before = initial.files.get(path);
      const after = now.files.get(path);
      if (before === null || after === null) {
        skipped.add(path);
        continue;
      }
      if (same(before, after)) continue;
      changes.push({ path, before, after });
    }
    // Keep the history bounded even when a repository has many excluded paths.
    let bytes = 0;
    const kept = changes.filter((change) => {
      const size = (change.before?.bytes.length ?? 0) + (change.after?.bytes.length ?? 0);
      if (bytes + size > 8 * MB) {
        skipped.add(change.path);
        return false;
      }
      bytes += size;
      return true;
    });
    if (skipped.size) {
      for (const turn of this.#turns)
        turn.changes = turn.changes.filter(({ path }) => !skipped.has(path) && (limit === undefined || path < limit));
    }
    this.#turns.push({
      seq,
      changes: kept,
      skipped: [...skipped].sort().slice(0, 100),
      omitted: Math.max(0, skipped.size - 100),
    });
    this.#previews.clear();
    let size = 0;
    for (let i = this.#turns.length - 1; i >= 0; i--) {
      for (const { before, after } of this.#turns[i]!.changes)
        size += (before?.bytes.length ?? 0) + (after?.bytes.length ?? 0);
      if (size > 8 * MB || this.#turns.length - i > 12) {
        this.#turns.splice(0, i + 1);
        break;
      }
    }
    this.#save();
  }

  #plan(seq: number) {
    const start = this.#turns.findIndex((turn) => turn.seq === seq);
    if (start < 0 || this.#pending) return;
    const changes = new Map<string, Change>();
    const excluded = new Set<string>();
    let unknownFrom: string | undefined;
    const recent = this.#turns.slice(start);
    for (const turn of recent) {
      for (const path of turn.skipped) excluded.add(path);
      for (const change of turn.changes) {
        if (excluded.has(change.path)) continue;
        const old = changes.get(change.path);
        // After a shortened list only paths known to have been covered are safe.
        if (!old && unknownFrom !== undefined && change.path >= unknownFrom) {
          excluded.add(change.path);
          continue;
        }
        // Someone else edited the same file between turns.
        if (old && !same(old.after, change.before)) return;
        changes.set(change.path, old ? { ...old, after: change.after } : change);
      }
      if (turn.omitted) {
        const last = turn.skipped.at(-1) ?? "";
        if (unknownFrom === undefined || last < unknownFrom) unknownFrom = last;
      }
    }
    return {
      changes: [...changes.values()].filter(({ before, after }) => !same(before, after)),
      skipped: [...excluded].slice(0, 100),
      omitted: unknownFrom !== undefined || excluded.size > 100,
    };
  }

  preview(seq: number) {
    const plan = this.#plan(seq);
    if (!plan) return null;
    const { changes, skipped, omitted } = plan;
    if (!changes.length && !skipped.length) return null;
    const id = this.#previews.get(seq) ?? crypto.randomUUID();
    this.#previews.set(seq, id);
    return {
      id,
      ...(skipped.length && { skipped, omitted }),
      files: changes.map(({ path, before }) => ({ path, remove: !before })),
    };
  }

  cut(cwd: string, seq: number, restore?: string) {
    if (restore) {
      const changes = this.#plan(seq)?.changes;
      if (!changes?.length || restore !== this.#previews.get(seq) || realpathSync(cwd) !== this.#root)
        throw new Error("The file preview expired. Edit the message again.");
      for (const { path, after } of changes) check(this.#root, path, after);
      const done: Change[] = [];
      try {
        for (const change of changes) {
          apply(this.#root, change);
          done.push(change);
        }
      } catch (error) {
        for (const { path, before, after } of done.reverse()) apply(this.#root, { path, before: after, after: before });
        throw error;
      }
    }
    this.#previews.clear();
    this.#turns = this.#turns.filter((turn) => turn.seq < seq);
    this.#save();
  }
}
