import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { answerOf, withSearchPath } from "../programs";
import { answerFrom } from "../store/download";

/** Some are 300 MB, and a line may be slow. */
export const INSTALL_MS = 30 * 60_000;
const ASK_MS = 20_000;
const NPM = "https://registry.npmjs.org";

/** The registry that packages come from, without a `/` at its end. A mirror's may have a name and a password in it. */
export function npm(): string {
  const registry = (process.env.VEYNODE_REGISTRY || NPM).replace(/\/$/, "");
  if (URL.canParse(registry)) return registry;
  throw new Error("VEYNODE_REGISTRY has to be an address, such as https://npm.example.com");
}

/**
 * A package of npm in one version, with what it depends on. This program is Bun, which does it; nothing the packages
 * bring runs meanwhile. `--no-cache`: else it takes what npm said some minutes ago, and knows no version from since
 * then. By its own name (`argv0`) it would take itself for Node, which cannot.
 */
export async function addPackage(at: string, name: string, version: string): Promise<void> {
  writeFileSync(join(at, "package.json"), '{ "private": true }');
  const command = [
    process.execPath,
    "add",
    "--ignore-scripts",
    "--exact",
    "--linker=hoisted",
    "--no-cache",
    `${name}@${version}`,
  ];
  const env = {
    ...withSearchPath(process.env),
    BUN_BE_BUN: "1",
    // Without the `/` Bun leaves out the last part of its path.
    ...(npm() !== NPM && { npm_config_registry: `${npm()}/` }),
  };
  const said = await answerOf(command, env, INSTALL_MS, { cwd: at, argv0: "bun" });
  if (said?.code === 0) return;
  let why = said?.text.trim().slice(-500) ?? "it took too long";
  // What it said may be that all went well.
  if (said && said.code === undefined) why = "it did not tell how it ended. Try it again";
  throw new Error(`npm's ${name} could not be installed: ${why}`);
}

/** All that npm has of a package. */
export async function versionsOf(name: string): Promise<string[]> {
  const answer = await answerFrom(new URL(`${npm()}/${name.replace("/", "%2f")}`), {
    signal: AbortSignal.timeout(ASK_MS),
  });
  if (!answer.ok) throw new Error(`npm did not say which versions ${name} has: the answer was ${answer.status}`);
  return Object.keys(((await answer.json()) as { versions?: object }).versions ?? {});
}
