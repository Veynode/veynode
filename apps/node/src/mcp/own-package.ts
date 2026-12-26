import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { OwnAppState } from "@veynode/protocol";

import { removeFolder, tidyAway, whole } from "../store/held";
import { addPackage, versionsOf } from "./npm-package";

/** Whoever was offline has it soon after. */
const AGAIN_MS = 5 * 60_000;
/** As often as Veynode looks for a new version of itself. */
const CHECK_MS = 4 * 3600_000;

type Npm = { add: typeof addPackage; versionsOf: typeof versionsOf };

/**
 * An App of Veynode's own that is a package of npm, with releases of its own. It stays at the newest version that this
 * Veynode understands. A new one is put beside the one that is there, which may run: whoever starts it next gets it.
 */
export class OwnPackage {
  onChange: () => void = () => {};
  /** Whether it gets new versions by itself. Else it only says that there is one. */
  isAutomatic: () => boolean = () => true;
  #state: OwnAppState = { is: "coming" };
  readonly #folder: string;
  readonly #name: string;
  readonly #range: string;
  readonly #npm: Npm;
  #coming: Promise<void> | undefined;
  #going: Promise<void> | undefined;
  #looking: Promise<void> | undefined;
  #later: Timer | undefined;
  #isWanted = false;
  #isTidy = false;

  /** `folder`: its own, for all versions. `spec`: such as `@veynode/git-mcp-app@^0.1.0`. */
  constructor(folder: string, spec: string, npm: Npm = { add: addPackage, versionsOf }) {
    const at = spec.lastIndexOf("@");
    this.#folder = folder;
    this.#name = spec.slice(0, at);
    this.#range = spec.slice(at + 1);
    this.#npm = npm;
  }

  get state(): OwnAppState {
    return this.#state;
  }

  /** Has it come, if it is not there, and stay new. How that goes is in `state`. */
  want(): void {
    const next = (ms: number) => {
      clearTimeout(this.#later);
      if (this.#isWanted) this.#later = setTimeout(() => this.want(), ms).unref();
    };
    this.program(true)
      .then(() => this.lookForNew())
      .then(
        () => next(CHECK_MS),
        () => next(AGAIN_MS),
      );
  }

  /** Gets a newer version, if there is one, or says so. Without the network the one that is there does. */
  lookForNew(): Promise<void> {
    return this.#look(this.isAutomatic).catch((error: Error) =>
      console.warn(`No newer ${this.#name}: ${error.message}`),
    );
  }

  /** The person wants the newest version now. */
  async update(): Promise<void> {
    await this.program(true);
    // One that goes on may only look.
    await this.#looking?.catch(() => undefined);
    await this.#look(() => true);
  }

  #look(mayBring: () => boolean): Promise<void> {
    return (this.#looking ??= (async () => {
      const newest = await this.#newest();
      const here = this.#here();
      if (!this.#isWanted || !here) return;
      const isNewer = Bun.semver.order(newest, here) > 0;
      if (isNewer && mayBring()) await this.#bring(newest);
      if (this.#isWanted)
        this.#tell({ is: "ready", version: this.#here(), newest: isNewer && !mayBring() ? newest : undefined });
    })().finally(() => (this.#looking = undefined)));
  }

  /** Its script, once it is there. `again`: also when it could not be had before. */
  async program(again = false): Promise<string> {
    this.#isWanted = true;
    if (!again && this.#state.is === "failed") throw new Error(this.#state.error);
    await (this.#coming ??= this.#get().finally(() => (this.#coming = undefined)));
    return this.#scriptOf(this.#here()!);
  }

  /** The person does not want it any more. `ended`: once its program has. */
  drop(ended: Promise<unknown>): Promise<void> {
    this.#isWanted = false;
    clearTimeout(this.#later);
    const going = (async () => {
      await Promise.allSettled([ended, this.#coming, this.#looking, this.#going]);
      // It may be wanted again by now.
      if (this.#isWanted) return;
      await removeFolder(this.#folder);
      this.#state = { is: "coming" };
    })()
      .catch((error: Error) => console.warn(`${this.#folder} is still there: ${error.message}`))
      .finally(() => {
        if (this.#going === going) this.#going = undefined;
      });
    return (this.#going = going);
  }

  /** For now: the node ends. */
  rest(): void {
    clearTimeout(this.#later);
  }

  #scriptOf(version: string, at = join(this.#folder, version)): string {
    return join(at, "node_modules", this.#name, "dist/main.js");
  }

  /** The newest version that is here, of those this Veynode understands. */
  #here(): string | undefined {
    if (!existsSync(this.#folder)) return undefined;
    return this.#best(readdirSync(this.#folder).filter((version) => existsSync(this.#scriptOf(version))));
  }

  #best(versions: string[]): string | undefined {
    return versions
      .filter((one) => Bun.semver.satisfies(one, this.#range))
      .toSorted(Bun.semver.order)
      .at(-1);
  }

  async #newest(): Promise<string> {
    const newest = this.#best(await this.#npm.versionsOf(this.#name));
    if (newest === undefined) throw new Error(`npm has no ${this.#name}@${this.#range}`);
    return newest;
  }

  async #bring(version: string): Promise<void> {
    await whole(join(this.#folder, version), async (at) => {
      await this.#npm.add(at, this.#name, version);
      if (!existsSync(this.#scriptOf(version, at))) throw new Error(`npm's ${this.#name} has no program`);
    });
  }

  async #get(): Promise<void> {
    await this.#going;
    if (!this.#here()) {
      this.#tell({ is: "coming" });
      try {
        await this.#bring(await this.#newest());
      } catch (error) {
        this.#tell({ is: "failed", error: (error as Error).message });
        throw error;
      }
    }
    // Only now, as the node starts: later an older one may still run.
    if (!this.#isTidy) {
      const here = this.#here();
      for (const other of readdirSync(this.#folder)) if (other !== here) tidyAway(join(this.#folder, other));
      this.#isTidy = true;
    }
    if (this.#state.is !== "ready") this.#tell({ is: "ready", version: this.#here() });
  }

  #tell(state: OwnAppState): void {
    if (Bun.deepEquals(state, this.#state)) return;
    this.#state = state;
    this.onChange();
  }
}
