import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { sweep } from "./waiting-room";

test("files that were dragged out go after a day, but not those that somebody has changed there", async () => {
  const all = mkdtempSync(join(tmpdir(), "veynode-dragged-"));
  try {
    const came = new Date("2026-01-01T12:00:00Z");
    for (const [name, written] of [
      ["left", "2020-01-01T00:00:00Z"],
      ["changed", "2026-01-01T13:00:00Z"],
    ] as const) {
      mkdirSync(join(all, name, "in"), { recursive: true });
      writeFileSync(join(all, name, "in/a.txt"), "a");
      utimesSync(join(all, name, "in/a.txt"), came, new Date(written));
      writeFileSync(join(all, `${name}.came`), "");
      utimesSync(join(all, `${name}.came`), came, came);
    }
    await sweep(all, came.getTime() + 3_600_000);
    expect(readdirSync(all)).toHaveLength(4);
    await sweep(all, came.getTime() + 90_000_000);
    expect(readdirSync(all).sort()).toEqual(["changed", "changed.came"]);
  } finally {
    rmSync(all, { recursive: true, force: true });
  }
});
