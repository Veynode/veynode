import { join } from "node:path";

import { readJson, replaceFile } from "./json-file";

/**
 * The Apps of the Marketplace that an agent has named by itself, or that the person declined, each with the chat where
 * that was, in `suggested-apps.json`. None of them is named again: who wants it knows of it.
 */
export class SuggestedApps {
  readonly #file: string;
  readonly #chats: Map<string, string>;

  constructor(home: string) {
    this.#file = join(home, "suggested-apps.json");
    this.#chats = new Map(Object.entries(readJson<Record<string, string>>(this.#file) ?? {}));
  }

  has(app: string): boolean {
    return this.#chats.has(app);
  }

  /** Whether this chat has had its one. */
  hadOne(chat: string): boolean {
    return [...this.#chats.values()].includes(chat);
  }

  add(app: string, chat: string): void {
    this.#chats.set(app, chat);
    replaceFile(this.#file, JSON.stringify(Object.fromEntries(this.#chats)));
  }
}
