/**
 * Finds the CSS that costs (AGENTS.md) which can be told for certain: a transition of everything, and a `:has()` after
 * which the browser looks at elements without a mark of their own. In stylesheets, Tailwind classes and inline styles.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

type Rule = "transition-all" | "has";
const INSTEAD: Record<Rule, string> = {
  "transition-all": "name what changes, as in `transition: opacity 0.2s` or `transition-colors`",
  has: "`:has()` styles the element it is asked of, or one with a class or attribute of its own (not a tag, `*`, [data-slot] or [data-part]): better, let the component set an attribute",
};

/** How often a file may, and why nothing cheaper does it. Adding a line here is a decision: ask first. */
const ALLOWED: { file: string; rule: Rule; times: number; why: string }[] = [];

/** With as many lines as before. */
const blank = (text: string) => text.replace(/[^\n]/g, " ");
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, blank);

/** Splits where `at` matches, but not within brackets or quotes. */
function split(text: string, at: RegExp): string[] {
  const parts = [""];
  let depth = 0;
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === "\\") {
      parts[parts.length - 1] += char + (text[++i] ?? "");
      continue;
    }
    if (quote) quote = char === quote ? "" : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (depth === 0 && at.test(char)) {
      parts.push("");
      continue;
    }
    parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** What each `:is()` or `:where()` of a compound may be. */
const choices = (compound: string): string[][] => {
  const found: string[][] = [];
  for (const { 0: name, index } of compound.matchAll(/:(?:is|where)\(/g)) {
    let depth = 1;
    let end = index + name.length;
    while (end < compound.length && depth > 0) {
      if (compound[end] === "(") depth++;
      if (compound[end] === ")") depth--;
      end++;
    }
    found.push(split(compound.slice(index + name.length, end - 1), /,/));
  }
  return found;
};

/** Without what is in the brackets of `:is()`, `:not()` and the like: that is no mark of the element by itself. */
const bare = (compound: string): string => {
  let out = "";
  let depth = 0;
  for (const char of compound) {
    if (char === "(") depth++;
    if (depth === 0) out += char;
    if (char === ")") depth--;
  }
  return out;
};

const MARK = /[.#][\w\\-]|\[(?!\s*data-(?:slot|part)\b)/;
const isMarked = (compound: string): boolean =>
  MARK.test(bare(compound)) ||
  choices(compound).some((options) => options.every((one) => isMarked(split(one, /[\s>+~]/).at(-1) ?? "")));

/** Whether what this selector styles is only found by way of a `:has()` on another element, and has no mark. */
function isBroad(selector: string): boolean {
  const compounds = split(selector, /[\s>+~]/);
  const last = compounds.pop();
  if (last === undefined) return false;
  if (compounds.some((compound) => compound.includes(":has(")) && !isMarked(last)) return true;
  return choices(last).some((options) => options.some(isBroad));
}

/** Of `transition` or `transition-property`. One that leaves the property out means all of them, too. */
function isAll(value: string, shorthand: boolean): boolean {
  return split(value.replace(/!important/, ""), /,/).some((one) => {
    const words = split(one, /\s/);
    if (words.includes("all")) return true;
    return (
      shorthand &&
      words.length > 0 &&
      words.every((word) =>
        /^(?:-?[\d.]+m?s|ease|linear|(?:ease-(?:in|out|in-out))|step-(?:start|end)|(?:steps|linear|cubic-bezier)\(.*\)|allow-discrete|normal)$/s.test(
          word,
        ),
      )
    );
  });
}
const DECLARATION = /^(?:-webkit-)?transition(-property)?\s*:\s*([\s\S]*)$/;
const isAllOf = (declaration: string): boolean => {
  const found = DECLARATION.exec(declaration.trim());
  return !!found && isAll(found[2]!, !found[1]);
};

type Found = { rule: Rule; line: number };

function inStyles(source: string): Found[] {
  const css = withoutComments(source);
  const found: Found[] = [];
  const line = (at: number) => css.slice(0, at).split("\n").length;
  /** The selectors of each block that is open, whole: a nested one with what stands around it. */
  const open: { selectors: string[]; at: number; told: boolean }[] = [{ selectors: [], at: 0, told: true }];
  let text = "";
  let from = 0;
  let quote = "";
  let depth = 0;
  const declared = () => {
    const block = open.at(-1)!;
    const at = from + (/\S/.exec(text)?.index ?? 0);
    if (text.trim() && !text.trim().startsWith("@import")) {
      // Only a block that says something styles anything. Once for each, at its selector.
      if (!block.told && block.selectors.some(isBroad)) found.push({ rule: "has", line: line(block.at) });
      block.told = true;
      if (isAllOf(text)) found.push({ rule: "transition-all", line: line(at) });
    }
    text = "";
  };
  for (let i = 0; i < css.length; i++) {
    const char = css[i]!;
    if (!text) from = i;
    if (char === "\\") {
      text += char + (css[++i] ?? "");
      continue;
    }
    if (quote) quote = char === quote ? "" : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (depth === 0 && char === ";") {
      declared();
      continue;
    } else if (depth === 0 && char === "{") {
      const around = open.at(-1)!;
      const prelude = text.trim();
      const at = from + (/\S/.exec(text)?.index ?? 0);
      open.push(
        prelude.startsWith("@")
          ? { ...around }
          : {
              selectors: split(prelude, /,/).flatMap((one) =>
                around.selectors.length === 0
                  ? [one]
                  : around.selectors.map((outer) =>
                      one.includes("&") ? one.replaceAll("&", () => outer) : `${outer} ${one}`,
                    ),
              ),
              at,
              told: false,
            },
      );
      text = "";
      continue;
    } else if (depth === 0 && char === "}") {
      declared();
      if (open.length > 1) open.pop();
      continue;
    }
    text += char;
  }
  return found;
}

/** The selector that the variants of a Tailwind class make, from left to right, or none where there is no `:has()`. */
function selectorOf(token: string): string | undefined {
  const variants = split(token, /:/).slice(0, -1);
  if (!variants.some((variant) => /(?:^|-)has-/.test(variant))) return;
  let selector = ".it";
  for (const variant of variants) {
    const own = /^\[(.*)\]$/s.exec(variant)?.[1]?.replaceAll("_", " ");
    if (/^(?:group|peer)-(?:not-)?has-/.test(variant)) selector = `.group:has(*) ${selector}`;
    else if (/^(?:not-)?has-/.test(variant)) selector += ":has(*)";
    else if (variant === "*") selector += " > *";
    else if (variant === "**") selector += " *";
    else if (own?.includes("&")) {
      const around = selector;
      selector = own.replaceAll("&", () => around);
    } else if (/^(?:data|aria)-/.test(variant))
      selector += `[${variant.replace(/^(data|aria)-\[/, "$1-").replace(/\]$/, "")}]`;
  }
  return selector;
}

const COMMENT_OR_STRING = /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$|("[^"\n]*"|'[^'\n]*'|`[^`]*`)/gm;

function inCode(source: string): Found[] {
  const found: Found[] = [];
  const line = (at: number) => source.slice(0, at).split("\n").length;
  const code = source.replace(COMMENT_OR_STRING, (all, string?: string) => (string ? all : blank(all)));
  for (const { 0: whole, 1: quoted, index } of code.matchAll(COMMENT_OR_STRING)) {
    if (!quoted) continue;
    const text = whole.slice(1, -1);
    for (const { 0: token, index: at } of text.matchAll(/[^\s]+/g)) {
      const here = line(index + 1 + at);
      const utility = split(token, /:/).at(-1) ?? "";
      if (/^!?(?:transition-all|transition-\[all\])!?$/.test(utility))
        found.push({ rule: "transition-all", line: here });
      const selector = selectorOf(token);
      if (selector && split(selector, /,/).some(isBroad)) found.push({ rule: "has", line: here });
    }
    // A style written as text: `cssText`, or a page of its own.
    for (const { 0: declaration, index: at } of text.matchAll(/(?<![\w-])transition(?:-property)?\s*:[^;{}"']*/g))
      if (isAllOf(declaration)) found.push({ rule: "transition-all", line: line(index + 1 + at) });
  }
  for (const { 1: property, 2: value, index } of code.matchAll(
    /\btransition(Property)?\s*[:=]\s*(?:"([^"\n]*)"|'[^'\n]*'|`[^`]*`)/g,
  ))
    if (value !== undefined && isAll(value, !property)) found.push({ rule: "transition-all", line: line(index) });
  return found;
}

/** Where a file breaks which rule. */
export const broken = (file: string, source: string): Found[] =>
  file.endsWith(".css") ? inStyles(source) : inCode(source);

if (import.meta.main) {
  const errors: string[] = [];
  const seen = new Set<string>();
  let count = 0;
  // `apps/mockup` is not in git.
  const folders = ["apps", "packages"].flatMap((top) =>
    readdirSync(join(ROOT, top)).flatMap((name) => (name === "mockup" ? [] : [join(top, name, "src")])),
  );
  for (const folder of folders) {
    let names: string[];
    try {
      names = readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" });
    } catch {
      continue; // A file, or a folder with no `src`.
    }
    for (const name of names) {
      if (!/\.(tsx?|css)$/.test(name) || /\.(test|gen)\.tsx?$/.test(name)) continue;
      count++;
      const file = join(folder, name);
      const all = broken(file, readFileSync(join(ROOT, file), "utf8"));
      for (const rule of Object.keys(INSTEAD) as Rule[]) {
        const here = all.filter((one) => one.rule === rule);
        const allowed = ALLOWED.find((one) => one.file === file && one.rule === rule);
        if (allowed) seen.add(`${file} ${rule}`);
        if (here.length === (allowed?.times ?? 0)) continue;
        const lines = here.map(({ line }) => line).join(", ");
        errors.push(
          allowed
            ? `${file}: ${rule} ${here.length} times (line ${lines || "none"}), and ${allowed.times} are allowed: ${INSTEAD[rule]}`
            : `${file}:${lines}: ${INSTEAD[rule]}`,
        );
      }
    }
  }
  for (const { file, rule } of ALLOWED)
    if (!seen.has(`${file} ${rule}`)) errors.push(`${file}: is not there any more, take it out of ALLOWED`);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log(`check-css: ${count} files hold`);
}
