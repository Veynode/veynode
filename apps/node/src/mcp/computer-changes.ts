/** What the agent has read of a window last, with what that was asked for. */
export type Looked = { args: Record<string, unknown>; lines: string[]; ms: number };

/** More than this is another window to the agent, which looks at it as a whole. */
const MOST_LINES = 40;
const MOST_TEXT = 4_000;

/** These come and go with each click and each scroll. What opens says `expanded`. */
const PASSING = new Set(["focused", "collapsed", "offscreen"]);
/** Each look gives the same things other refs. */
const plain = (line: string): string =>
  line
    .trim()
    .replace(/^@\w+:e\d+ /, "")
    .replace(/ \[([\w, -]+)\]$/, (_, states: string) => {
      const left = states.split(", ").filter((state) => !PASSING.has(state));
      return left.length > 0 ? ` [${left.join(", ")}]` : "";
    });

/** What is in `lines` and not in `others`, as often as it is there more. */
function more(lines: string[], others: string[]): string[] {
  const left = new Map<string, number>();
  for (const line of others) left.set(plain(line), (left.get(plain(line)) ?? 0) + 1);
  return lines.filter((line) => {
    const count = left.get(plain(line)) ?? 0;
    left.set(plain(line), count - 1);
    return count <= 0;
  });
}

export const isSameWindow = (before: string[], after: string[]): boolean =>
  before.length === after.length && more(after, before).length === 0;

/** What is another in a window than it was, in the lines of a look, so that nobody has to read all of it again. */
export function changesIn(before: string[], after: string[]): string {
  const come = more(after, before).map((line) => `+ ${line.trim()}`);
  const gone = more(before, after).map((line) => `- ${plain(line)}`);
  if (come.length + gone.length === 0) return "Nothing in the window is different yet";
  const said = [...come, ...gone].join("\n");
  if (come.length + gone.length > MOST_LINES || said.length > MOST_TEXT)
    return "Much in the window is different now: computer_look says what";
  return `Different in the window now:\n${said}`;
}
