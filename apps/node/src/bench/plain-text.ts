/** An operating system command, a string for the terminal, a control sequence, a short escape, a control, or text. */
const TOKEN =
  // oxlint-disable-next-line no-control-regex -- Escape sequences are what it looks for.
  /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b[PX^_][^\x1b]*(?:\x1b\\)?|\x1b\[([0-?]*)[ -/]*([@-~])|\x1b[ -/]*[0-~]|[\x00-\x1f\x7f]|[^\x00-\x1f\x7f]+/g;
const OTHER_SCREEN = /^\?(?:.*;)?(?:47|1047|1049)(?:;|$)/;
const TAB = 8;
/** No terminal here is larger, and the cursor stays in it. */
const MOST_ROWS = 500;
const MOST_COLUMNS = 1000;
/** So many cells are left out before text at most: a small output could ask for more than there is memory. */
const MOST_BLANK = 2_000_000;

/**
 * What a terminal printed, as somebody reads it: without colors, and with what was written over gone, as of a progress
 * bar or a line that was edited. It is no emulator: lines are as long as they were printed, and what a full-screen
 * program draws is left out. `fullScreen`: one is running.
 */
export function plainText(output: string): { lines: string[]; fullScreen: boolean } {
  /** A cell each. A wide character has an empty one after it. */
  let lines: string[][] = [[]];
  let [row, column] = [0, 0];
  /** Lines that were ended since the screen was cleared. It is never further down than these and the screen. */
  let ended = 0;
  let blank = 0;
  let fullScreen = false;
  /** The cursor was put in the corner, and nothing was written since. */
  let home = false;

  const line = () => {
    while (lines.length <= row) lines.push([]);
    return lines[row]!;
  };
  const clear = () => {
    lines = [[]];
    [row, column] = [0, 0];
    ended = 0;
  };
  const put = (text: string) => {
    const cells = line();
    blank += Math.max(0, column - cells.length);
    if (blank > MOST_BLANK) column = Math.min(column, cells.length);
    while (cells.length < column) cells.push(" ");
    for (const character of text) {
      const width = character <= "~" ? 1 : Bun.stringWidth(character);
      if (width === 0) {
        // It belongs to the one before.
        const before = cells[column - 1] === "" ? column - 2 : column - 1;
        if (cells[before] !== undefined) cells[before] += character;
        continue;
      }
      cells[column] = character;
      if (width === 2) cells[column + 1] = "";
      column += width;
    }
  };
  const control = (parameters: string, final: string) => {
    if ((final === "h" || final === "l") && OTHER_SCREEN.test(parameters)) fullScreen = final === "h";
    if (fullScreen) return;
    const first = Number.parseInt(parameters, 10) || 0;
    const count = first || 1;
    if (final === "A") row = Math.max(0, row - count);
    else if (final === "B") row = Math.max(row, Math.min(row + count, ended + MOST_ROWS - 1));
    else if (final === "C") column = Math.max(column, Math.min(column + count, MOST_COLUMNS - 1));
    else if (final === "D") column = Math.max(0, column - count);
    else if (final === "G") column = Math.min(count, MOST_COLUMNS) - 1;
    else if (final === "P") line().splice(column, count);
    else if (final === "H") home = /^(?:1?(?:;1?)?)$/.test(parameters);
    else if (final === "K") {
      const cells = line();
      if (first === 0) cells.length = Math.min(cells.length, column);
      else cells.fill(" ", 0, first === 1 ? column + 1 : undefined);
    } else if (final === "J") {
      if (first >= 2 || (first === 0 && home)) return clear();
      if (first === 1) return;
      const cells = line();
      cells.length = Math.min(cells.length, column);
      lines.length = row + 1;
    }
  };

  for (const [token, parameters, final] of output.matchAll(TOKEN)) {
    if (final !== undefined) control(parameters ?? "", final);
    else if (token === "\x1bc") {
      fullScreen = false;
      clear();
    } else if (fullScreen) continue;
    else if (token === "\n") {
      row++;
      ended++;
    } else if (token === "\r") column = 0;
    else if (token === "\b") column = Math.max(0, column - 1);
    else if (token === "\t") column = (Math.floor(column / TAB) + 1) * TAB;
    else if (token >= " " && token !== "\x7f") {
      home = false;
      put(token);
    }
  }
  const read = lines.map((cells) => cells.join("").trimEnd());
  return { lines: read.slice(0, read.findLastIndex((one) => one !== "") + 1), fullScreen };
}
