/** One piece of JSON. A text that has no end yet is one too. */
const PIECE = /\s+|"(?:[^"\\]|\\.)*(?:"|\\?$)|[{}[\],:]|[^\s"{}[\],:]+/gsy;
/** What is left of a sign that is written as `\n` or `\u00e4`, when the rest of it is still to come. */
const HALF_SIGN = /^((?:[^\\]|\\u[\da-f]{4}|\\[^u])*)\\(?:u[\da-f]{0,3})?$/is;

/**
 * What an object has so far, of which only the beginning is written. A text in it is there as far as it goes; a name
 * without its value, and a number or a word that may go on, are not. Undefined: there is no object yet.
 */
export function partialJson(text: string): Record<string, unknown> | undefined {
  const open: ("}" | "]")[] = [];
  /** Its beginning that is whole once what is open is closed. */
  let whole: string | undefined;
  let last = "";
  for (const { 0: piece, index } of text.matchAll(PIECE)) {
    if (piece.trim() === "") continue;
    const end = index + piece.length;
    const isName = open.at(-1) === "}" && last !== ":";
    const until = (written: string) => (whole = written + open.toReversed().join(""));
    if (piece === "{" || piece === "[") {
      open.push(piece === "{" ? "}" : "]");
      until(text.slice(0, end));
    } else if (piece === "}" || piece === "]") {
      open.pop();
      until(text.slice(0, end));
    } else if (piece.startsWith('"')) {
      const isOver = piece.length > 1 && /^"(?:[^"\\]|\\.)*"$/s.test(piece);
      if (!isName) until(text.slice(0, index) + (isOver ? piece : `${HALF_SIGN.exec(piece)?.[1] ?? piece}"`));
    } else if (piece !== "," && piece !== ":" && end < text.length) until(text.slice(0, end));
    last = piece;
  }
  if (!whole?.trimStart().startsWith("{")) return undefined;
  try {
    return JSON.parse(whole) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}
