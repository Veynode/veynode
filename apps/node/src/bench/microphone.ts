import type { DesktopMicrophone } from "@veynode/protocol";
import { existsSync } from "node:fs";

import { answerOf, isWindows } from "../programs";
import { changeDriver, type DriverStep } from "./microphone-driver";

/**
 * The drivers that a page speaks into: what is played on one, the apps there hear from a microphone. That of a Mac has the
 * same name, that of Windows is the other end of the cable.
 */
const BLACKHOLE = "BlackHole 2ch";
export const BLACKHOLE_FILE = "/Library/Audio/Plug-Ins/HAL/BlackHole2ch.driver";
const CABLE = "CABLE Output";
const LOOK_MS = 3_000;
/** Without a word for so long the program ends, and nothing plays on the device any more. */
const QUIET_MS = 5_000;

type Device = {
  _name?: string;
  coreaudio_default_audio_output_device?: string;
};

/** Whether a page can speak into this computer with the program of a `Voice`. */
async function findMicrophone(program: string): Promise<DesktopMicrophone | undefined> {
  if (isWindows) {
    const said = (await answerOf([program], process.env, LOOK_MS))?.out.trim();
    if (said === undefined) return undefined;
    return said === "ready" ? { device: CABLE } : { missing: said === "speaker" ? "speaker" : "driver" };
  }
  if (!existsSync(BLACKHOLE_FILE)) return { missing: "driver" };
  const said = await answerOf(["/usr/sbin/system_profiler", "SPAudioDataType", "-json"], process.env, LOOK_MS);
  return microphoneOf(said?.out ?? "");
}

/** Of a Mac. `said`: what system_profiler knows of the devices for sound. */
export function microphoneOf(said: string): DesktopMicrophone {
  let devices: Device[] = [];
  try {
    const { SPAudioDataType: groups = [] } = JSON.parse(said) as { SPAudioDataType?: { _items?: Device[] }[] };
    devices = groups.flatMap(({ _items = [] }) => _items);
  } catch {}
  const driver = devices.find(({ _name }) => _name === BLACKHOLE);
  // macOS loads it only when it starts.
  if (!driver) return { missing: "restart" };
  // Who speaks would hear themselves in the sound of the computer.
  if (driver.coreaudio_default_audio_output_device === "spaudio_yes") return { missing: "speaker" };
  return { device: BLACKHOLE };
}

/** Speaks into the driver. `program`: scripts/build-voice.ts and build-voice-windows.ts make it. */
export class Voice {
  readonly program: string;
  #child: Bun.Subprocess<"pipe", "ignore", "ignore"> | undefined;
  #quiet: Timer | undefined;
  #isChanging = false;
  /** It has ended by itself: the driver is gone. The next word does not start it anew, or each would. */
  #hasFailed = false;

  constructor(program: string) {
    this.program = program;
  }

  look = (): Promise<DesktopMicrophone | undefined> => findMicrophone(this.program);

  /** See `changeDriver`. One after the other: the system would ask twice. */
  async change(step: DriverStep): Promise<DesktopMicrophone | undefined> {
    if (this.#isChanging) throw new Error("It is under way: confirm it on that computer");
    this.#isChanging = true;
    this.end();
    try {
      return await changeDriver(step, this.look, BLACKHOLE_FILE);
    } finally {
      this.#isChanging = false;
    }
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
    return Bun.spawn([this.program, isWindows ? "play" : "BlackHole2ch_UID"], {
      stdin: "pipe",
      stdout: "ignore",
      stderr: "ignore",
      windowsHide: true,
      onExit: (ended) => {
        if (this.#child !== ended) return;
        this.#child = undefined;
        this.#hasFailed = true;
      },
    });
  }
}
