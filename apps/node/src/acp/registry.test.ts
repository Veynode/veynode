import { expect, test } from "bun:test";

import { listedIn } from "./registry";

const SHA = "a".repeat(64);
const agent = (id: string, distribution: object, more: object = {}) => ({
  ...{ id, name: id, version: "1.0.0", authors: ["Me <me@example.com>"], distribution },
  ...more,
});
/** What is in the files beside the archives. */
const beside: Record<string, string> = {};
const listed = (...agents: object[]) =>
  listedIn(JSON.stringify({ agents }), "darwin-arm64", (archive) => Promise.resolve(beside[archive]));
const downloads = async (...agents: object[]) => (await listed(...agents)).map(({ download }) => download);

test("a package is installed in one version only", async () => {
  const npx = (name: string) => agent("a", { npx: { package: name, args: ["--acp"] } });
  expect(await downloads(npx("@some/agent@2.11.0"))).toEqual([
    { kind: "npm", name: "@some/agent", version: "2.11.0", args: ["--acp"], env: {} },
  ]);
  expect(await downloads(npx("agent"), npx("agent@latest"), npx("agent@^1.0.0"), npx("--registry=x"))).toEqual(
    Array(4).fill(undefined),
  );
});

test("a file is only got when the registry says what is in it, and it is for this computer", async () => {
  const file = (system: string, sha256?: string) =>
    agent("a", { binary: { [system]: { archive: "https://example.com/a.tar.gz", cmd: "./a", sha256 } } });
  expect(await downloads(file("darwin-aarch64", SHA))).toMatchObject([{ kind: "file", sha256: SHA, program: "./a" }]);
  expect(await downloads(file("darwin-aarch64"), file("darwin-aarch64", "abc"), file("linux-x86_64", SHA))).toEqual(
    Array(3).fill(undefined),
  );
});

test("a sum the registry does not say is the one beside the file, never instead of one it says", async () => {
  const file = (name: string, sha256?: string) =>
    agent(name, {
      binary: { "darwin-aarch64": { archive: `https://example.com/${name}.zip`, cmd: "./a", sha256 } },
    });
  beside["https://example.com/a.zip"] = SHA.toUpperCase();
  beside["https://example.com/b.zip"] = "<html>";
  expect(await downloads(file("a"), file("b"), file("a", "abc"), file("a", "b".repeat(64)))).toMatchObject([
    { sha256: SHA },
    undefined,
    undefined,
    { sha256: "b".repeat(64) },
  ]);
});

test("one that is not as it should be is left out, and the others stay", async () => {
  const good = agent("good", {});
  const all = [agent("../up", {}), agent("bad-version", {}, { version: "../1" }), { id: "nothing" }, good];
  expect((await listed(...all, agent("claude-acp", {}))).map(({ id }) => id)).toEqual(["good"]);
});
