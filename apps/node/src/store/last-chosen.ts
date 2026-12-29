import { join } from "node:path";

import { readJson, replaceFile } from "./json-file";

/** What a new chat begins with, by the category of the setting. Not the mode: what an agent may do is chosen anew. */
export type LastChosen = { model?: string | undefined; thought_level?: string | undefined };

/** How the person had each agent set last, by its id, in `last-chosen.json`. */
export class LastChosenStore {
  readonly #file: string;
  #agents: Record<string, LastChosen>;

  constructor(home: string) {
    this.#file = join(home, "last-chosen.json");
    this.#agents = readJson<Record<string, LastChosen>>(this.#file) ?? {};
  }

  of(agent: string): LastChosen | undefined {
    return this.#agents[agent];
  }

  set(agent: string, chosen: LastChosen): void {
    const before = this.#agents[agent];
    if (before?.model === chosen.model && before?.thought_level === chosen.thought_level) return;
    const agents = { ...this.#agents, [agent]: chosen };
    replaceFile(this.#file, JSON.stringify(agents));
    this.#agents = agents;
  }
}
