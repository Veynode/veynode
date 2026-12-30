import type { DiskPlaces } from "@veynode/protocol";
import { readFile, stat } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { basename, join, parse } from "node:path";

import { answerOf, isWindows, plainPath } from "../programs";
import type { Place } from "./folder-watch";
import { isThere } from "./on-disk";

/** Where a Mac, and most kinds of Linux, have what is plugged in or comes over the network. */
const MAC_DISKS = "/Volumes";
const LINUX_DISKS = ["/run/media", "/media", "/mnt"];

/** Where the person looks first. Null: it is still the `known` version. */
export async function diskPlaces(known?: string): Promise<DiskPlaces | null> {
  const home = homedir();
  const names = ["Desktop", "Documents", "Downloads"];
  // Not what is in them: a Mac would ask the person first.
  const [there, disks] = await Promise.all([
    Promise.all(names.map((name) => stat(join(home, name)).catch(() => undefined))),
    disksNow(),
  ]);
  const found = {
    home: plainPath(home),
    places: names.flatMap((name, i) => (there[i]?.isDirectory() ? [{ name, path: plainPath(join(home, name)) }] : [])),
    disks,
    ...(!isWindows && { trash: plainPath(trashFolder(home)) }),
  };
  const version = Bun.hash(JSON.stringify(found)).toString(36);
  return version === known ? null : { ...found, version };
}

function trashFolder(home: string): string {
  if (process.platform === "darwin") return join(home, ".Trash");
  return join(process.env.XDG_DATA_HOME || join(home, ".local/share"), "Trash/files");
}

/** Where it would be seen that one comes or goes. */
export async function whereDisks(): Promise<Place> {
  if (process.platform === "darwin") return { folders: [MAC_DISKS] };
  const { username } = userInfo();
  const wanted = LINUX_DISKS.flatMap((folder) => [folder, join(folder, username)]);
  const there = await Promise.all(wanted.map(isThere));
  return { folders: wanted.filter((_, i) => there[i]) };
}

/** Those beside the one that the system is on, without asking them anything: one on the network may not answer. */
async function disksNow(): Promise<DiskPlaces["disks"]> {
  if (isWindows) {
    const own = parse(homedir()).root.charAt(0).toUpperCase();
    // A and B are for floppy disks.
    const letters = [..."CDEFGHIJKLMNOPQRSTUVWXYZ"].filter((letter) => letter !== own);
    const there = await Promise.all(letters.map((letter) => within(isThere(`${letter}:/`))));
    return letters.filter((_, i) => there[i]).map((letter) => ({ name: `${letter}:`, path: `${letter}:/` }));
  }
  if (process.platform === "darwin") {
    const said = await answerOf(["/sbin/mount"], process.env);
    return disksOf(said?.out ?? "", "darwin");
  }
  return disksOf(await readFile("/proc/self/mounts", "utf8").catch(() => ""), "linux");
}
const LETTER_MS = 1000;
const within = (asked: Promise<boolean>) => Promise.race([asked, Bun.sleep(LETTER_MS).then(() => false)]);

/** From what the system says is mounted: `mount` of a Mac, or the `mounts` of Linux. */
export function disksOf(mounts: string, platform: "darwin" | "linux"): DiskPlaces["disks"] {
  const paths = mounts.split("\n").flatMap((line) => {
    if (platform === "darwin") {
      const [, path, how = ""] = / on (\/Volumes\/.+) \(([^()]*)\)$/.exec(line) ?? [];
      // The Finder does not show it either.
      return path === undefined || how.split(", ").includes("nobrowse") ? [] : [path];
    }
    const written = line.split(" ")[1] ?? "";
    const path = written.replace(/\\([0-7]{3})/g, (_, code: string) => String.fromCharCode(parseInt(code, 8)));
    return LINUX_DISKS.some((folder) => path.startsWith(`${folder}/`)) ? [path] : [];
  });
  return [...new Set(paths)].toSorted().map((path) => ({ name: basename(path), path }));
}
