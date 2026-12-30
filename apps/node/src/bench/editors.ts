import type { EditorProgram } from "@veynode/protocol";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

import { answerOf, find, isWindows, outside, OWN_GROUP } from "../programs";

/**
 * `app`: as it is called among the apps of a Mac. `command`: on Linux. `exe`: where its installer puts it on Windows, in
 * the person's own folder for programs or in that of all.
 */
type Editor = EditorProgram & { app: string; command?: string[]; exe?: string };

const EDITORS: Editor[] = [
  { id: "vscode", name: "VS Code", app: "Visual Studio Code", command: ["code"], exe: "Microsoft VS Code/Code.exe" },
  { id: "cursor", name: "Cursor", app: "Cursor", command: ["cursor"], exe: "cursor/Cursor.exe" },
  { id: "zed", name: "Zed", app: "Zed", command: ["zed", "zeditor"], exe: "Zed/Zed.exe" },
  { id: "windsurf", name: "Windsurf", app: "Windsurf", command: ["windsurf"], exe: "Windsurf/Windsurf.exe" },
  {
    ...{ id: "antigravity", name: "Antigravity", app: "Antigravity" },
    ...{ command: ["antigravity"], exe: "Antigravity/Antigravity.exe" },
  },
  { id: "vscodium", name: "VSCodium", app: "VSCodium", command: ["codium"], exe: "VSCodium/VSCodium.exe" },
  {
    ...{ id: "sublime", name: "Sublime Text", app: "Sublime Text" },
    ...{ command: ["subl"], exe: "Sublime Text/sublime_text.exe" },
  },
  { id: "intellij", name: "IntelliJ IDEA", app: "IntelliJ IDEA", command: ["idea"] },
  { id: "webstorm", name: "WebStorm", app: "WebStorm", command: ["webstorm"] },
  { id: "pycharm", name: "PyCharm", app: "PyCharm", command: ["pycharm"] },
  { id: "xcode", name: "Xcode", app: "Xcode" },
  { id: "nova", name: "Nova", app: "Nova" },
  { id: "bbedit", name: "BBEdit", app: "BBEdit" },
];

/** Where it is on this computer. */
function placeOf({ app, command = [], exe }: Editor): string | undefined {
  if (process.platform === "darwin")
    return ["/Applications", join(homedir(), "Applications")]
      .map((folder) => join(folder, `${app}.app`))
      .find((path) => existsSync(path));
  if (!isWindows) return command.map((name) => find(name)).find((path) => path !== null) ?? undefined;
  if (exe === undefined) return undefined;
  const { LOCALAPPDATA, ProgramFiles } = process.env;
  return [LOCALAPPDATA && join(LOCALAPPDATA, "Programs", exe), ProgramFiles && join(ProgramFiles, exe)].find(
    (path) => path && existsSync(path),
  );
}

export const installedEditors = (): EditorProgram[] =>
  EDITORS.filter((one) => placeOf(one) !== undefined).map(({ id, name }) => ({ id, name }));

/** Opens a file or a folder in one that is installed. It goes on by itself, also when Veynode ends. */
export async function openInEditor(id: string, path: string): Promise<void> {
  const editor = EDITORS.find((one) => one.id === id);
  const program = editor && placeOf(editor);
  if (!program) throw new Error("This editor is not installed there any more");
  // Not a word that the editor would take for an option.
  if (!isAbsolute(path) || !existsSync(path)) throw new Error("This file is not there any more");
  if (process.platform === "darwin") {
    const said = await answerOf(["open", "-a", program, path], process.env);
    if (said?.code !== 0) throw new Error(`${editor.name} did not open it`);
    return;
  }
  Bun.spawn(outside([program, path]), {
    ...{ stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    detached: OWN_GROUP,
  }).unref();
}
