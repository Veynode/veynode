import { beginning } from "@veynode/protocol/printed";

/** What was to be written into a field. `before`: what stood there, as far as it is known. */
export type Writing = { ref: string; text: string; replace: boolean; before: string | undefined };

/** What it takes to look at a field, and to write into it. */
export type FieldHands = {
  get: (ref: string, property: "value" | "states") => Promise<unknown>;
  act: (command: string, args: Record<string, unknown>) => Promise<unknown>;
  rest: (ms: number) => Promise<unknown>;
};

/** An app shows what was typed a moment later, some of them much later. */
const LOOKS_MS = [0, 150, 350];
/** Typed key by key, with this between two of them. More than that would take too long. */
const KEY_MS = 20;
const MOST_KEYS = 200;
const MOST_SHOWN = 200;

/** agent-desktop has written, and what it read then was something else. Many apps only say it later, or in another way. */
export const isUnproven = (error: string): boolean =>
  error.includes("Post-action state does not match") || error.includes('"TEXT_DROPPED"');

/** As two of them are compared: an app has other spaces and ends of lines than an agent. */
const plain = (text: string): string =>
  text
    .normalize("NFC")
    .replaceAll(/[\u200b\u200e\u200f\ufeff]/g, "")
    .replaceAll("\u00a0", " ")
    .replaceAll(/\r\n?/g, "\n")
    .trimEnd();
const timesIn = (text: string, all: string): number => plain(all).split(plain(text)).length - 1;

export async function valueOf(hands: FieldHands, ref: string): Promise<string | undefined> {
  const said = await hands.get(ref, "value").catch(() => undefined);
  const { value } = (said ?? {}) as { value?: unknown };
  return value === null ? "" : typeof value === "string" ? value : undefined;
}

/**
 * Whether a text that may not have arrived did, by what the field says, and writes it in another way when it is sure that
 * it did not. Throws when it is not there, or nobody can say so: it must not be typed twice.
 */
export async function madeSure(hands: FieldHands, writing: Writing): Promise<string> {
  const { ref, text, replace, before } = writing;
  const states = await hands.get(ref, "states").catch(() => undefined);
  if (JSON.stringify(states)?.includes('"secure"'))
    throw new Error("The field hides what is in it, so nobody can say whether the text is there. Do not type it again");
  const isThere = (now: string): boolean =>
    replace ? plain(now) === plain(text) : plain(text) !== "" && timesIn(text, now) > timesIn(text, before ?? "");
  const look = async (): Promise<string | undefined> => {
    let now: string | undefined;
    for (const ms of LOOKS_MS) {
      if (ms > 0) await hands.rest(ms);
      now = await valueOf(hands, ref);
      if (now === undefined || isThere(now)) break;
    }
    return now;
  };
  const first = await look();
  if (first === undefined)
    throw new Error("The field does not say what is in it. Look at the window before you type it again");
  if (isThere(first)) return "Done: the field has it";
  // Something came of it: an app may write a number or a date in its own way.
  if (!replace && (before === undefined || plain(before) !== plain(first))) throw new Error(unclear(first));
  const other = otherWay(writing, first);
  if (!other) throw new Error(notThere(first));
  await hands.act(...other).catch((error: Error) => {
    if (!isUnproven(error.message)) throw error;
  });
  const second = await look();
  if (second !== undefined && isThere(second)) return "Done: it took a second way, and the field has it now";
  throw new Error(second === undefined || second === first ? notThere(first) : unclear(second));
}

/** Another way than the one that did nothing. The words that some fields show while they are empty count as a value too. */
function otherWay(
  { ref, text, replace }: Writing,
  now: string,
): [command: string, args: Record<string, unknown>] | undefined {
  if (plain(now) === "") return replace ? ["type", { ref_id: ref, text }] : ["set_value", { ref_id: ref, value: text }];
  // The key at the end of a line would send off what is there.
  if (replace || text.length > MOST_KEYS || /[\r\n]/.test(text)) return undefined;
  return ["type", { ref_id: ref, text, interval_ms: KEY_MS }];
}

const shown = (text: string): string =>
  JSON.stringify(text.length <= MOST_SHOWN ? text : `${beginning(text, MOST_SHOWN)}…`);
const unclear = (now: string): string =>
  `The field says ${shown(now)} now. That is not just what was typed: look whether it is right, and do not type it again before`;
const notThere = (now: string): string =>
  `The text did not get into the field, which says ${shown(now)}. Click into it first, then computer_type with \`replace\` ` +
  `and all that is to be in it. If it still does not work, ask the person`;
