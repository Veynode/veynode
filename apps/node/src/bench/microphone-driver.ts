import type { DesktopMicrophone } from "@veynode/protocol";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { answerOf, isWindows } from "../programs";
import { fileAt } from "../store/download";
import { removeFolder } from "../store/held";
import { letToFront } from "./web/front";
import { unzip } from "./web/unzip";

/** From its maker, as Veynode ships none. The sum is of the one that was tried: another one is not installed. */
const FROM = isWindows
  ? {
      name: "VB-CABLE",
      url: "https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack46.zip",
      sha256: "bc44e8974191a5a2427d6c979e2dab08dbb09925f3f435dfa2f0ba3e45b6eb90",
    }
  : {
      name: "BlackHole",
      url: "https://existential.audio/downloads/BlackHole2ch-0.7.1.pkg",
      sha256: "57b540f27a3e29c37e310e01bee0fdfab76733087e47f997ef9dccf851400dcf",
    };
/** The person may have to walk to that computer. */
const CONFIRM_MS = 5 * 60_000;
/** macOS brings its sound back within some seconds. */
const LOADED_MS = 15_000;
const LOOK_MS = 500;

/** macOS asks for the password itself, and gives it to nobody. A parameter called `line` fails: it is a word of AppleScript. */
export const AS_ADMIN = `on run {theCommand, theReason}
do shell script theCommand with prompt theReason with administrator privileges
end run`;
/** Windows asks in a window of its own. The path comes by the environment, as a name may have any letter in it. */
const CANCELLED = 99;
const SET_UP = `$ErrorActionPreference = 'Stop'
$how = New-Object Diagnostics.ProcessStartInfo $env:VEYNODE_SETUP, ($env:VEYNODE_DOES + ' -h')
$how.UseShellExecute = $true
$how.Verb = 'runas'
try { [Diagnostics.Process]::Start($how).WaitForExit() }
catch {
  $why = $_.Exception.GetBaseException()
  if ($why.NativeErrorCode -eq 1223) { exit ${CANCELLED} }
  Write-Output $why.Message
  exit 1
}`;

async function confirmed(command: string[], env: Record<string, string | undefined> = process.env): Promise<void> {
  const answer = await answerOf(command, env, CONFIRM_MS);
  if (!answer) throw new Error("Nobody has confirmed it on that computer");
  if (answer.code === 0) return;
  // -128 is Cancel in macOS, and 1223 in Windows.
  if (answer.text.includes("(-128)") || answer.code === CANCELLED)
    throw new Error("Nothing was changed: it was cancelled on that computer");
  throw new Error(`${FROM.name}: ${answer.text.trim().slice(0, 300) || "its setup has failed"}`);
}
const onMac = (line: string, why: string) => confirmed(["/usr/bin/osascript", "-e", AS_ADMIN, line, why]);
/** Then it knows a driver that has just come or gone, without a restart of the computer. */
const LOAD = "/usr/bin/killall coreaudiod";

export type DriverStep = "install" | "load" | "remove";

/**
 * Installs the driver, has macOS load it, or removes it: once the person has confirmed it on that computer, to its system.
 * `look`: how it is now. `onMacAt`: where that of a Mac is.
 */
export async function changeDriver(
  step: DriverStep,
  look: () => Promise<DesktopMicrophone | undefined>,
  onMacAt: string,
): Promise<DesktopMicrophone | undefined> {
  if (step === "install" || isWindows) {
    const folder = mkdtempSync(join(tmpdir(), "veynode-driver-"));
    try {
      const file = join(folder, isWindows ? "driver.zip" : "driver.pkg");
      await getDriver(file);
      if (isWindows) {
        await unzip(await Bun.file(file).bytes(), folder);
        const env = {
          ...process.env,
          VEYNODE_SETUP: join(folder, "VBCABLE_Setup_x64.exe"),
          VEYNODE_DOES: step === "remove" ? "-u" : "-i",
        };
        letToFront();
        await confirmed(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", SET_UP], env);
      } else
        await onMac(
          `/usr/sbin/installer -pkg '${file}' -target / && ${LOAD}`,
          "Veynode installs BlackHole 2ch, so that you can speak into this Mac from your other devices.",
        );
    } finally {
      // Windows holds a program for a moment after its end. The driver is there or gone all the same.
      await removeFolder(folder).catch(() => {});
    }
  } else if (step === "load")
    await onMac(LOAD, "Veynode starts the sound of this Mac again, so that it knows BlackHole.");
  else
    await onMac(
      `/bin/rm -rf '${onMacAt}' && { /usr/sbin/pkgutil --forget audio.existential.BlackHole2ch; ${LOAD}; }`,
      "Veynode removes BlackHole 2ch from this Mac.",
    );
  return await outcome(step, look);
}

async function getDriver(file: string): Promise<void> {
  const sum = await fileAt(new URL(FROM.url), file, "sha256").catch((error: Error) => {
    throw new Error(`${FROM.name} could not be downloaded there: ${error.message}`, { cause: error });
  });
  if (sum.toString("hex") !== FROM.sha256)
    throw new Error(`${FROM.name} is not the one Veynode knows any more. Get it from its maker's page`);
}

/** The system takes some seconds until it knows of it. */
async function outcome(
  step: DriverStep,
  look: () => Promise<DesktopMicrophone | undefined>,
): Promise<DesktopMicrophone | undefined> {
  const late = Date.now() + LOADED_MS;
  for (;;) {
    const now = await look();
    const missing = now && "missing" in now ? now.missing : undefined;
    if (step === "remove" ? missing === "driver" : missing !== "driver" && missing !== "restart") return now;
    if (Date.now() > late) {
      // A Mac that has not loaded it says so by itself.
      if (missing === "restart") return now;
      throw new Error(`Restart that computer to finish ${step === "remove" ? "removing" : "installing"} ${FROM.name}`);
    }
    await Bun.sleep(LOOK_MS);
  }
}

/** Where the person chooses the speakers. */
export async function openSoundSettings(): Promise<void> {
  letToFront();
  if (isWindows) await answerOf(["explorer.exe", "ms-settings:sound"], process.env);
  else await answerOf(["/usr/bin/open", "x-apple.systempreferences:com.apple.Sound-Settings.extension"], process.env);
}
