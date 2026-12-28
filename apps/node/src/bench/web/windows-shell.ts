import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { answerOf, isWindows, ofWindows } from "../../programs";

/**
 * What Windows knows of Veynode besides its entry in the Start menu: the name and the icon of its notifications, and
 * "Open in Veynode" in the menu of a folder. All of it is the person's own, and needs no administrator. A package of the
 * Store has the first from its manifest, and could write none of this.
 */
export const APP_ID = "com.veynode.desktop";
/** What Windows starts by when a notification is pressed. Without one of its own Electron makes up another each time. */
export const ACTIVATOR = "{FEF708EE-6B53-4362-81B6-F2B2145669B3}";

/** Runs this program where nobody sees a console, once more words are behind it. */
export type Line = { program: string; words: string };

const CLASSES = "HKEY_CURRENT_USER\\Software\\Classes";
const NAMED = [CLASSES, "AppUserModelId", APP_ID].join("\\");
/** Electron writes this one itself, with the program that is to be started. */
const STARTED = [CLASSES, "CLSID", ACTIVATOR].join("\\");
/** A folder, the empty space in an open one, and a drive. */
const IN_MENUS = ["Directory", "Directory\\Background", "Drive"].map((of) =>
  [CLASSES, of, "shell\\Veynode"].join("\\"),
);

/** The values of each key, or nothing where the key is to go with all that is in it. "" is the value without a name. */
type Keys = Record<string, Record<string, string> | undefined>;

/** The text of a `.reg` file. */
export function registryText(keys: Keys): string {
  const text = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;
  const blocks = Object.entries(keys).map(([key, values]) =>
    values
      ? [`[${key}]`, ...Object.entries(values).map(([name, value]) => `${name ? text(name) : "@"}=${text(value)}`)]
      : [`[-${key}]`],
  );
  return ["Windows Registry Editor Version 5.00", ...blocks.map((lines) => lines.join("\r\n")), ""].join("\r\n\r\n");
}

async function write(keys: Keys): Promise<void> {
  if (!isWindows) return;
  const file = join(tmpdir(), `veynode-${randomUUID()}.reg`);
  try {
    writeFileSync(file, `\uFEFF${registryText(keys)}`, "utf16le");
    const said = await answerOf([ofWindows("reg.exe"), "import", file], process.env);
    if (said?.code !== 0) throw new Error(said?.text.trim() || "reg.exe does not run here");
  } finally {
    rmSync(file, { force: true });
  }
}

/** `icon`: a file that stays. */
export const nameApp = (icon: string): Promise<void> =>
  write({ [NAMED]: { DisplayName: "Veynode", IconUri: icon, CustomActivator: ACTIVATOR } });
export const forgetApp = (): Promise<void> => write({ [NAMED]: undefined, [STARTED]: undefined });

export const menuKeys = ({ program, words }: Line, icon: string): Keys =>
  Object.fromEntries(
    IN_MENUS.flatMap((key) => [
      [key, { "": "Open in Veynode", Icon: icon }],
      // The dot: of a drive it is `C:\`, and that would take the quote behind it for a part of the path.
      [`${key}\\command`, { "": `"${program}" ${words} show folder "%V\\."` }],
    ]),
  );
export const placeInMenus = (line: Line, icon: string): Promise<void> => write(menuKeys(line, icon));
export const takeFromMenus = (): Promise<void> => write(Object.fromEntries(IN_MENUS.map((key) => [key, undefined])));
