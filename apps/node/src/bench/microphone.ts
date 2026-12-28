import type { DesktopMicrophone } from "@veynode/protocol";
import { existsSync } from "node:fs";

import { answerOf } from "../programs";

/** The driver that a page speaks into: what is played on it, the apps there hear from a microphone of the same name. */
const DRIVER = "BlackHole 2ch";
const DRIVER_FILE = "/Library/Audio/Plug-Ins/HAL/BlackHole2ch.driver";
const LOOK_MS = 3_000;
const UID = "BlackHole2ch_UID";
/** Without a word for so long the program ends, and nothing plays on the device any more. */
const QUIET_MS = 5_000;

type Device = {
  _name?: string;
  coreaudio_default_audio_output_device?: string;
};

/** Whether a page can speak into this Mac. On Linux the engine makes a microphone by itself. */
export async function findMicrophone(): Promise<DesktopMicrophone | undefined> {
  if (process.platform !== "darwin") return undefined;
  if (!existsSync(DRIVER_FILE)) return { missing: "driver" };
  const said = await answerOf(["/usr/sbin/system_profiler", "SPAudioDataType", "-json"], process.env, LOOK_MS);
  return microphoneOf(said?.out ?? "");
}

/** `said`: what system_profiler knows of the devices for sound. */
export function microphoneOf(said: string): DesktopMicrophone {
  let devices: Device[] = [];
  try {
    const { SPAudioDataType: groups = [] } = JSON.parse(said) as { SPAudioDataType?: { _items?: Device[] }[] };
    devices = groups.flatMap(({ _items = [] }) => _items);
  } catch {}
  const driver = devices.find(({ _name }) => _name === DRIVER);
  // macOS loads it only when it starts.
  if (!driver) return { missing: "restart" };
  // Who speaks would hear themselves in the sound of the computer.
  if (driver.coreaudio_default_audio_output_device === "spaudio_yes") return { missing: "speaker" };
  return { device: DRIVER };
}

/** Speaks into the driver. `program`: scripts/build-voice.ts makes it. */
export class Voice {
  readonly #command: string[];
  #child: Bun.Subprocess<"pipe", "ignore", "ignore"> | undefined;
  #quiet: Timer | undefined;
  /** It has ended by itself: the driver is gone. The next word does not start it anew, or each would. */
  #hasFailed = false;

  constructor(program: string) {
    this.#command = [program, UID];
  }

  /** `pcm`: of 48 kHz, mono, 16 bit. */
  say(pcm: Uint8Array): void {
    if (this.#hasFailed) return;
    clearTimeout(this.#quiet);
    this.#quiet = setTimeout(() => this.end(), QUIET_MS);
    this.#child ??= this.#start();
    const { stdin } = this.#child;
    // It may have just ended, which `onExit` tells.
    const write = async () => {
      await stdin.write(pcm);
      await stdin.flush();
    };
    void write().catch(() => {});
  }

  end(): void {
    clearTimeout(this.#quiet);
    const child = this.#child;
    this.#child = undefined;
    this.#hasFailed = false;
    child?.kill();
  }

  #start(): Bun.Subprocess<"pipe", "ignore", "ignore"> {
    return Bun.spawn(this.#command, {
      stdin: "pipe",
      stdout: "ignore",
      stderr: "ignore",
      onExit: (ended) => {
        if (this.#child !== ended) return;
        this.#child = undefined;
        this.#hasFailed = true;
      },
    });
  }
}
