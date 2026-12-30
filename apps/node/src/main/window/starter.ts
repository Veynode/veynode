import { app, dialog } from "electron";
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** So long it is waited for: `vn desktop` gives the node 30 s to start, 90 s on Windows. Then it is left to itself. */
const WAIT_MS = process.platform === "win32" ? 120_000 : 60_000;
/** Of what it wrote, for a dialog. */
const LAST_LINES = 15;

/**
 * What is in the app itself, beside which Veynode puts it (bench/web/electron.ts). The node names the program it is to
 * run. When the person has started the app, as from the Dock, it is Veynode that has to open the window.
 */
const program = app.commandLine.getSwitchValue("veynode");
if (program !== "") require(join(program, "main.js"));
else {
  try {
    // Beside it in the app that is among the person's others, else from `…/<version>/Veynode.app/Contents/Resources/app`,
    // or `…/<version>/resources/app`.
    const up = process.platform === "darwin" ? "../../../../.." : "../../..";
    const file = [".", up].map((at) => join(app.getAppPath(), at, "opens.json")).find((one) => existsSync(one));
    const [command, ...words] = JSON.parse(readFileSync(file!, "utf8")) as string[];
    start(command!, words);
  } catch {
    ask();
  }
}

/** Runs it, and stays until it has ended: nobody else would hear that it failed. */
function start(command: string, words: string[]): void {
  // A file and no pipe: what goes on after this app has ended may still write there.
  const file = join(mkdtempSync(join(tmpdir(), "veynode-open-")), "errors");
  const errors = openSync(file, "w");
  const child = spawn(command, words, { detached: true, stdio: ["ignore", "ignore", errors] });
  closeSync(errors);
  const late = setTimeout(() => app.exit(0), WAIT_MS);
  const tidy = () => {
    clearTimeout(late);
    try {
      rmSync(dirname(file), { recursive: true, force: true });
    } catch {
      // On Windows it stays for as long as something writes there.
    }
  };
  child
    // The window has an icon of its own in the Dock.
    .on("spawn", () => void app.whenReady().then(() => app.dock?.hide()))
    .on("error", () => {
      tidy();
      ask();
    })
    .on("exit", (code) => {
      const said = code === 0 ? "" : readFileSync(file, "utf8").trim().split("\n").slice(-LAST_LINES).join("\n");
      tidy();
      if (code === 0) app.exit(0);
      else tell("Veynode could not be opened", [said, "See more in a terminal: vn logs"].filter(Boolean).join("\n\n"));
    });
}

function ask(): void {
  tell("Veynode cannot be found", "Open it in a terminal: vn desktop");
}

function tell(message: string, detail: string): void {
  void app.whenReady().then(async () => {
    await app.dock?.show();
    app.focus({ steal: true });
    await dialog.showMessageBox({ message, detail });
    app.exit(1);
  });
}
