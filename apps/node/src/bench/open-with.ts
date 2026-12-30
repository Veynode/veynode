import type { DiskApp } from "@veynode/protocol";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";

import { answerOf, find, isWindows, ofWindows, outside, OWN_GROUP } from "../programs";
import { rooted } from "./on-disk";

/** Windows has no list to ask for that a script gets, but shows its own. */
const CHOOSER = "choose";
const MOST_APPS = 20;

/** The usual app first, then the others by name, each once. */
const MAC_APPS = `function run([path]) {
  ObjC.import("AppKit")
  const space = $.NSWorkspace.sharedWorkspace, url = $.NSURL.fileURLWithPath(path)
  const usual = space.URLForApplicationToOpenURL(url)
  const all = space.URLsForApplicationsToOpenURL(url)
  const paths = []
  for (let i = 0; i < all.count; i++) paths.push(all.objectAtIndex(i).path.js)
  return JSON.stringify({ usual: usual.isNil() ? null : usual.path.js, paths })
}`;

export function macApps({ usual, paths }: { usual: string | null; paths: string[] }): DiskApp[] {
  const seen = new Set<string>();
  const nameOf = (path: string) => basename(path).replace(/\.app$/, "");
  const sorted = paths.toSorted(
    (a, b) => Number(b === usual) - Number(a === usual) || nameOf(a).localeCompare(nameOf(b)),
  );
  return sorted
    .flatMap((path) => {
      const name = nameOf(path);
      // The same one may be on the disk twice, such as on an image that is still open.
      if (seen.has(name)) return [];
      seen.add(name);
      return [{ id: path, name, ...(path === usual && { isDefault: true as const }) }];
    })
    .slice(0, MOST_APPS);
}

/** What `gio mime <type>` prints: the usual one in its first line, and all that are registered below. */
export function gioApps(text: string): { usual: string | undefined; ids: string[] } {
  const ids = [...text.matchAll(/^\s+(\S+\.desktop)\s*$/gm)].map((match) => match[1]!);
  const usual = /^Default application.*:\s*(\S+\.desktop)\s*$/m.exec(text)?.[1];
  return { usual, ids: [...new Set(usual ? [usual, ...ids] : ids)] };
}

const dataFolders = () => [
  process.env.XDG_DATA_HOME || join(homedir(), ".local/share"),
  ...(process.env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":"),
  "/var/lib/flatpak/exports/share",
  "/var/lib/snapd/desktop",
];

async function linuxApps(path: string): Promise<DiskApp[]> {
  if (!find("gio")) return [];
  const about = await answerOf(["gio", "info", "-a", "standard::content-type", path], process.env);
  const type = /standard::content-type:\s*(\S+)/.exec(about?.out ?? "")?.[1];
  if (!type) return [];
  const said = await answerOf(["gio", "mime", type], { ...process.env, LC_ALL: "C" });
  const { usual, ids } = gioApps(said?.out ?? "");
  const all = await Promise.all(
    ids.slice(0, MOST_APPS).map(async (id): Promise<DiskApp[]> => {
      const file = dataFolders()
        .map((folder) => join(folder, "applications", id))
        .find((one) => existsSync(one));
      if (!file) return [];
      const name = /^Name=(.+)$/m.exec(await readFile(file, "utf8").catch(() => ""))?.[1];
      return name ? [{ id: file, name, ...(id === usual && { isDefault: true as const }) }] : [];
    }),
  );
  return all.flat();
}

function there(path: string): string {
  const at = rooted(path);
  if (!existsSync(at)) throw new Error("This is not there any more");
  return at;
}

export async function appsFor(path: string): Promise<DiskApp[]> {
  const at = there(path);
  if (isWindows) return [{ id: CHOOSER, name: "Choose an app…" }];
  if (process.platform !== "darwin") return await linuxApps(at);
  const said = await answerOf(["/usr/bin/osascript", "-l", "JavaScript", "-e", MAC_APPS, at], process.env);
  if (said?.code !== 0) return [];
  return macApps(JSON.parse(said.out) as Parameters<typeof macApps>[0]);
}

/** It goes on by itself, also when Veynode ends. */
const start = (command: string[], env = process.env) =>
  Bun.spawn(outside(command), {
    ...{ env, stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    detached: OWN_GROUP,
  }).unref();

export async function openOnDisk(path: string, app?: string): Promise<void> {
  const at = there(path);
  // Only what was offered: not any program by its path.
  const chosen = app === undefined ? undefined : (await appsFor(path)).find(({ id }) => id === app);
  if (app !== undefined && !chosen) throw new Error("This app is not there any more");
  if (process.platform === "darwin") {
    const said = await answerOf(["/usr/bin/open", ...(chosen ? ["-a", chosen.id] : []), at], process.env);
    if (said?.code !== 0) throw new Error(`${chosen?.name ?? "The system"} did not open it`);
  } else if (isWindows) {
    if (chosen) start([ofWindows("rundll32.exe"), "shell32.dll,OpenAs_RunDLL", at]);
    // The path comes by the environment: a name may have what a command line takes for its own.
    else
      start(
        [
          ofWindows("WindowsPowerShell\\v1.0\\powershell.exe"),
          "-NoProfile",
          "-Command",
          "Invoke-Item -LiteralPath $env:VN_OPEN",
        ],
        { ...process.env, VN_OPEN: at },
      );
  } else if (find("gio")) start(chosen ? ["gio", "launch", chosen.id, at] : ["gio", "open", at]);
  else if (find("xdg-open")) start(["xdg-open", at]);
  else throw new Error("There is nothing here that opens files. Install it with: sudo apt install xdg-utils");
}
