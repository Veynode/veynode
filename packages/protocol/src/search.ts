import type { Session } from "./session";

// Apart from the rest, as `printed.ts` is: only what searches needs it, and the first script of the page has no room.

/** Marks that a letter may have or not, as in é, once they stand by themselves. */
const MARKS = /[\u0300-\u036f]/g;
// oxlint-disable-next-line no-control-regex -- all that has no accents
const ASCII = /^[\0-\x7f]*$/;

/** A text as it is searched: capitals and accents count for nothing. A sigma is another one at the end of a word. */
export const folded = (text: string): string =>
  ASCII.test(text)
    ? text.toLowerCase()
    : text.normalize("NFD").replace(MARKS, "").normalize("NFC").toLowerCase().replace(MARKS, "").replaceAll("ς", "σ");

/** What there is to look for in what the person typed. Each of them has to occur, wherever. */
export const wordsIn = (query: string): string[] => [...new Set(folded(query).split(/\s+/).filter(Boolean))];

/** Where a chat is and who works in it, as far as somebody would look for it. `names`: what else those are called. */
export function aboutChat({ title, cwd, noFolder, agent = "terminal" }: Session, ...names: string[]): string {
  // The home folder is in all of them, and a folder that Veynode made has a name that nobody knows.
  const folder = noFolder ? "" : cwd.replace(/^(?:[a-z]:)?[\\/](?:home|users)[\\/][^\\/]+/i, "");
  return folded([title, folder, agent, ...names].join("\n"));
}

/** A line in pieces: every second one is what was looked for. */
export function marked(line: string, words: string[]): string[] {
  const text = line.normalize("NFC");
  if (!words.some(Boolean)) return [text];
  // In ASCII the offsets already agree. Else a folded character may occupy more or less room.
  const ascii = ASCII.test(text);
  const places: [from: number, to: number][] = [];
  let low = "";
  if (ascii) low = text.toLowerCase();
  else {
    let at = 0;
    for (const letter of text) {
      const now = folded(letter);
      for (let i = 0; i < now.length; i++) places.push([at, at + letter.length]);
      low += now;
      at += letter.length;
    }
  }
  let hits: Uint8Array | undefined;
  for (const word of words) {
    if (!word) continue;
    for (let i = low.indexOf(word); i >= 0; i = low.indexOf(word, i + word.length)) {
      hits ??= new Uint8Array(text.length);
      const end = i + word.length;
      hits.fill(1, ascii ? i : places[i]![0], ascii ? end : places[end - 1]![1]);
    }
  }
  if (!hits) return [text];
  const pieces: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (hits[i] === pieces.length % 2) continue;
    pieces.push(text.slice(start, i));
    start = i;
  }
  pieces.push(text.slice(start));
  return pieces;
}
