import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** What System Settings calls each, and its folder in Veynode's. */
const HOLDERS = {
  computerUse: { name: "Veynode Computer Use", at: "computer-use" },
  access: { name: "Veynode", at: "access" },
  notices: { name: "Veynode", at: "notices" },
} as const;
type Kind = keyof typeof HOLDERS;

const programOf = (kind: Kind) => {
  const { name } = HOLDERS[kind];
  return join(`${name}.app`, "Contents", "MacOS", name);
};

/**
 * A program that holds permissions of macOS for those that are started through it: `computerUse` for the ones that see
 * and control this computer, `access` for the node, the agents and the terminals. `notices` shows the notifications. macOS knows it by its bytes, so it lives in `home`, outside every version of Veynode, and an update leaves
 * it as it is: only one with a higher revision takes its place, and then the person has to allow it again. `brought`: the
 * folder of the one that came with this version. Undefined where there is none.
 */
export function placeHolder(brought: string, home: string, kind: Kind): string | undefined {
  const { at } = HOLDERS[kind];
  const folder = join(home, at);
  if (revisionOf(brought, kind) > revisionOf(folder, kind)) put(brought, folder, kind);
  const program = join(folder, programOf(kind));
  return existsSync(program) ? program : undefined;
}

function put(brought: string, folder: string, kind: Kind): void {
  const app = join(folder, `${HOLDERS[kind].name}.app`);
  const coming = join(folder, `coming-${process.pid}`);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  cpSync(join(brought, `${HOLDERS[kind].name}.app`), coming, { recursive: true });
  rmSync(app, { recursive: true, force: true });
  renameSync(coming, app);
  writeFileSync(join(folder, "revision"), `${revisionOf(brought, kind)}\n`);
}

/**
 * The one for computer use, where it is from before `window-video` and so does not run it: it has not the name in it. Only
 * the person replaces it, as they have to allow the new one again.
 */
export function holderUpgrade(brought: string, home: string) {
  const knows = (folder: string) => {
    const program = join(folder, programOf("computerUse"));
    return existsSync(program) ? readFileSync(program).includes("window-video") : undefined;
  };
  const folder = join(home, HOLDERS.computerUse.at);
  return {
    isDue: () => knows(folder) === false && knows(brought) === true,
    make: () => put(brought, folder, "computerUse"),
  };
}

/** 0: there is none. */
function revisionOf(folder: string, kind: Kind): number {
  if (!existsSync(join(folder, programOf(kind)))) return 0;
  try {
    return Number(readFileSync(join(folder, "revision"), "utf8")) || 0;
  } catch {
    return 0;
  }
}
