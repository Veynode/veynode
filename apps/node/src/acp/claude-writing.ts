import { partialJson } from "../mcp/partial-json";

/** The part of what the model says that is used here, as it comes (`SDKPartialAssistantMessage` in Claude Code's SDK). */
export type ClaudeStream = {
  type: "stream_event";
  /** Of an agent of its own. */
  parent_tool_use_id?: string | null;
  event: {
    type: string;
    index?: number;
    content_block?: { type: string; id?: string; name?: string };
    delta?: { type: string; partial_json?: string };
  };
};

/** Its adapter tells what a tool is to get only once a whole field of it is written: an App would draw nothing until then. */
export const WRITING_WANTED = { type: "stream_event" };

/** A page hears of it this often at most, and seldomer the longer it is: about 20 KB a second, whatever it is. */
const OFTEN_MS = 250;
const CHARACTERS_PER_MS = 20;
/** What is longer comes with the call itself. */
const LONGEST = 200_000;

type Tell = (toolCallId: string, tool: string, input: Record<string, unknown>) => void;
type Writing = { id: string; tool: string; text: string; toldAt: number; timer?: Timer | undefined };

/** What Claude Code writes for a tool, while it still does. `isWanted`: whether anybody wants to know that of this one. */
export class ClaudeWriting {
  readonly #isWanted: (tool: string) => boolean;
  readonly #tell: Tell;
  /** By their place in the message. */
  readonly #open = new Map<number, Writing>();

  constructor(isWanted: (tool: string) => boolean, tell: Tell) {
    this.#isWanted = isWanted;
    this.#tell = tell;
  }

  hear({ parent_tool_use_id: parent, event }: ClaudeStream): void {
    if (parent) return;
    const { type, index = -1, content_block: block, delta } = event;
    if (type === "message_start") return this.stop();
    if (type === "content_block_start") {
      const { type: kind, id, name: tool } = block ?? {};
      if (kind !== "tool_use" || !id || !tool || !this.#isWanted(tool)) return;
      const writing = { id, tool, text: "", toldAt: Date.now() };
      this.#open.set(index, writing);
      // Its App loads meanwhile.
      return this.#tell(id, tool, {});
    }
    const writing = this.#open.get(index);
    if (!writing) return;
    if (type === "content_block_stop") {
      this.#open.delete(index);
      return this.#say(writing);
    }
    if (type !== "content_block_delta" || delta?.type !== "input_json_delta") return;
    writing.text += delta.partial_json ?? "";
    const wait = Math.max(OFTEN_MS, writing.text.length / CHARACTERS_PER_MS);
    writing.timer ??= setTimeout(() => this.#say(writing), Math.max(writing.toldAt + wait - Date.now(), 0));
  }

  /** What was still being written will not be. */
  stop(): void {
    for (const { timer } of this.#open.values()) clearTimeout(timer);
    this.#open.clear();
  }

  #say(writing: Writing): void {
    clearTimeout(writing.timer);
    writing.timer = undefined;
    writing.toldAt = Date.now();
    const input = writing.text.length > LONGEST ? undefined : partialJson(writing.text);
    if (input) this.#tell(writing.id, writing.tool, input);
  }
}
