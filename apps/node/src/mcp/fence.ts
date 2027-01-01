/** As many backticks as it takes, so that nothing in the text ends it. */
export function fenceFor(text: string, least = 3): string {
  return "`".repeat(Math.max(least - 1, ...(text.match(/`+/g) ?? []).map(({ length }) => length)) + 1);
}

/** A text as it is, in Markdown. */
export function fenced(text: string, language = ""): string {
  const fence = fenceFor(text);
  return `${fence}${language}\n${text}\n${fence}`;
}
