import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { OwnPackage } from "./own-package";

const NAME = "@veynode/git-mcp-app";
let folder: string;
let asked: string[];
let onNpm: string[];
let fails: boolean;
let held: Promise<void> | undefined;

/** As npm would have it. */
async function add(at: string, name: string, version: string): Promise<void> {
  asked.push(version);
  await held;
  if (fails) throw new Error("offline");
  mkdirSync(join(at, "node_modules", name, "dist"), { recursive: true });
  writeFileSync(join(at, "node_modules", name, "dist/main.js"), "");
}
const packageOf = (range: string) =>
  new OwnPackage(folder, `${NAME}@${range}`, { add, versionsOf: () => Promise.resolve(onNpm) });

beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), "veynode-own-")), "git");
  [asked, onNpm, fails, held] = [[], ["0.1.0"], false, undefined];
});
afterEach(() => rmSync(join(folder, ".."), { recursive: true, force: true }));

test("it is got once, in the newest version that goes with this Veynode", async () => {
  onNpm = ["0.1.0", "0.1.10", "0.1.9", "0.1.11-beta.1", "0.2.0"];
  const one = packageOf("^0.1.0");
  const [script, same] = await Promise.all([one.program(), one.program()]);
  expect(same).toBe(script);
  expect(existsSync(script)).toBe(true);
  await packageOf("^0.1.0").program();
  expect(asked).toEqual(["0.1.10"]);
  await packageOf("^0.2.0").program();
  expect(readdirSync(folder)).toEqual(["0.2.0"]);
});

test("a newer one comes beside the one that may run, which goes with the next start", async () => {
  const one = packageOf("^0.1.0");
  const before = await one.program();
  onNpm.push("0.1.1");
  one.isAutomatic = () => false;
  await one.lookForNew();
  expect(await one.program()).toBe(before);
  expect(one.state).toEqual({ is: "ready", version: "0.1.0", newest: "0.1.1" });
  one.isAutomatic = () => true;
  fails = true;
  await one.lookForNew();
  expect([await one.program(), one.state]).toEqual([before, { is: "ready", version: "0.1.0", newest: "0.1.1" }]);
  fails = false;
  await one.lookForNew();
  expect(await one.program()).toContain("0.1.1");
  expect(existsSync(before)).toBe(true);
  await packageOf("^0.1.0").program();
  expect(readdirSync(folder)).toEqual(["0.1.1"]);
});

test("one that does not come by itself comes when the person wants it", async () => {
  const one = packageOf("^0.1.0");
  one.isAutomatic = () => false;
  await one.program();
  onNpm.push("0.1.1");
  await one.update();
  expect(await one.program()).toContain("0.1.1");
  expect(one.state).toEqual({ is: "ready", version: "0.1.1" });
  fails = true;
  onNpm.push("0.1.2");
  await expect(one.update()).rejects.toThrow("offline");
});

test("when it cannot be had, only who asks for it again has it tried again", async () => {
  fails = true;
  const one = packageOf("^0.1.0");
  await expect(one.program()).rejects.toThrow("offline");
  expect(one.state).toEqual({ is: "failed", error: "offline" });
  await expect(one.program()).rejects.toThrow("offline");
  expect(asked).toHaveLength(1);
  fails = false;
  await one.program(true);
  expect(one.state).toEqual({ is: "ready", version: "0.1.0" });
});

test("removed while it comes, it does not stay, and wanted again it is there", async () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  held = promise;
  const one = packageOf("^0.1.0");
  const coming = one.program();
  const gone = one.drop(Promise.resolve());
  resolve();
  await Promise.all([coming, gone]);
  expect(existsSync(folder)).toBe(false);

  await one.program();
  const going = one.drop(Promise.resolve());
  const script = await one.program();
  await going;
  expect(existsSync(script)).toBe(true);
});
