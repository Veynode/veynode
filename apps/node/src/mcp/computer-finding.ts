import type { Node } from "./computer-lines";
import { lineOf } from "./computer-lines";

/** Asks agent-desktop for something that only looks. */
type Look = (command: string, args: Record<string, unknown>) => Promise<unknown>;
export type Wanted = { text?: string | undefined; role?: string | undefined };
/** `isAll`: all of the window was searched. */
export type Found = { matches: Node[]; isAll: boolean };

const MOST_FOUND = 30;
/** A window that takes longer is searched part by part. */
const WHOLE_MS = 3_000;
const PART_MS = 2_500;
const PARTS_MS = 9_000;
const MOST_PARTS = 8;
/** What a window is about is in one of these. */
const MAIN = /^(webarea|main|document|article)$/i;

const isTooMuch = (error: unknown): boolean =>
  /exceeded its deadline|deadline exhausted|could not be read/.test((error as Error).message);

/**
 * Searches a window, and one with too much in it by its large parts, the main one first, until something is found there.
 * `slow`: the windows that were too much before, which begin with that.
 */
export async function search(
  look: Look,
  window: { app?: string | undefined; window_id?: string | undefined },
  { text, role }: Wanted,
  slow: Set<string>,
): Promise<Found> {
  const key = window.window_id ?? window.app ?? "";
  const find = async (where: object, timeout_ms: number): Promise<Node[]> => {
    const said = await look("find", { ...where, text, role, limit: MOST_FOUND, timeout_ms });
    return ((said ?? {}) as { matches?: Node[] }).matches ?? [];
  };
  let why: unknown;
  if (!slow.has(key))
    try {
      return { matches: await find(window, WHOLE_MS), isAll: true };
    } catch (error) {
      if (!isTooMuch(error)) throw error;
      why = error;
      slow.add(key);
    }
  const until = Date.now() + PARTS_MS;
  const outline = (await look("snapshot", { ...window, compact: true, skeleton: true }).catch((error: unknown) => {
    throw why ?? error;
  })) as { tree?: Node };
  const nodes = outline.tree ? allOf(outline.tree) : [];
  const near = nodes.filter((node) => node.ref_id !== undefined && fits(node, { text, role }));
  if (near.length > 0) return { matches: near.slice(0, MOST_FOUND), isAll: false };
  const size = ({ children_count = 0 }: Node) => children_count;
  const parts = nodes
    .filter((node) => node.ref_id !== undefined && size(node) > 0)
    .toSorted((a, b) => Number(MAIN.test(b.role ?? "")) - Number(MAIN.test(a.role ?? "")) || size(b) - size(a));
  let isAll = parts.length <= MOST_PARTS;
  for (const { ref_id } of parts.slice(0, MOST_PARTS)) {
    const left = until - Date.now();
    if (left <= 0) return { matches: [], isAll: false };
    try {
      const matches = await find({ root: ref_id }, Math.min(PART_MS, left));
      if (matches.length > 0) return { matches, isAll: false };
    } catch (error) {
      if (!isTooMuch(error)) throw error;
      isAll = false;
    }
  }
  return { matches: [], isAll };
}

const allOf = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(allOf)];
const same = (text: string): string => text.normalize("NFC").trim().toLowerCase();
const wordsIn = ({ name, description, value }: Node): string[] =>
  [name, description, value].filter((one) => typeof one === "string").map(same);
const fits = (node: Node, { text, role }: Wanted): boolean =>
  (role === undefined || same(node.role ?? "") === same(role)) &&
  (text === undefined || wordsIn(node).some((one) => one.includes(same(text))));

/** What one can do something with, by what that is. */
const USABLE = {
  click:
    /button|link|menuitem|checkbox|radio|tab$|switch|combobox|popup|toggle|slider|disclosure|option|treeitem|text(field|area)/i,
  type: /text(field|area)|search|combobox|edit/i,
  select: /combobox|popup|menubutton|list|select|radiogroup/i,
};
export type Use = keyof typeof USABLE;

/**
 * The one thing that is called so. What is called exactly so goes before what has it in its name, and what can be used
 * before the words in it. Of several none: a guess would click the wrong one.
 */
export function theOne(matches: Node[], name: string, use: Use): string {
  const known = matches.filter(({ ref_id }) => ref_id !== undefined);
  const isUsable = ({ role = "" }: Node) => USABLE[use].test(role);
  const isExact = (node: Node) => wordsIn(node).includes(same(name));
  const [usable, exact] = [known.filter(isUsable), known.filter(isExact)];
  // The words beside a field are not the field.
  const groups = [usable.filter(isExact), usable, ...(use === "click" ? [exact, known] : [])];
  const group = groups.find((one) => one.length > 0);
  if (group?.length === 1) return group[0]!.ref_id!;
  if (group)
    throw new Error(
      `Several are called ${JSON.stringify(name)}. Nothing was done: say which \`ref\`\n${listed(group)}`,
    );
  if (known.length === 0) throw new NotFound(name);
  throw new Error(`None of these is something to ${use}. Nothing was done: say which \`ref\`\n${listed(known)}`);
}

export class NotFound extends Error {
  constructor(name: string) {
    super(
      `Nothing in the window is called ${JSON.stringify(name)}. Nothing was done. computer_look says what is there; it may ` +
        "also be in a menu, or further down in a page that loads as one scrolls",
    );
  }
}

const listed = (nodes: Node[]): string => nodes.map((node) => lineOf(node)).join("\n");
