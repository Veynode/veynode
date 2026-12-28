/**
 * Finds what a page must not do in the page stack: rules E1, E2 and E3 of packages/navigation/RULES.md. In a browser on a
 * computer nothing shows that they are broken, only on a phone. What is no part of a page is in `ALLOWED`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

type Rule = "safe-area" | "fixed" | "height";
const INSTEAD: Record<Rule, string> = {
  "safe-area": "keep clear with --stack-inset-*, not env(safe-area-inset-*) (E1)",
  fixed: "nothing in a page is fixed to the window: use sticky, or absolute in the page (E2)",
  height: "use height: 100%, or var(--stack-window) for a view, not the height of the window (E3)",
};

/** Dialogs, drawers and toasts are the design system's: these are fixed, and as high as the window lets them. */
const CHECKED: Record<string, Rule[]> = {
  "apps/web/src": ["safe-area", "fixed", "height"],
  "packages/chat/src": ["safe-area", "fixed", "height"],
  "packages/ui/src": ["safe-area"],
};

/** How often a file may, and why it is no part of a page. Adding a line here is a decision: ask first. */
const ALLOWED: { file: string; rule: Rule; times: number; why: string }[] = [
  { file: "apps/web/src/app.css", rule: "safe-area", times: 2, why: "says how high the window and its bar are" },
  { file: "apps/web/src/app.css", rule: "height", times: 4, why: "says how high the window is, and the splash" },
  { file: "apps/web/src/app.css", rule: "fixed", times: 2, why: "the splash, and the window's bar in `vn desktop`" },
  { file: "apps/web/src/features/agents/FirstTalk.tsx", rule: "fixed", times: 1, why: "drawn ahead, never seen" },
  { file: "apps/web/src/features/agents/FolderPicker.tsx", rule: "height", times: 1, why: "in a dialog" },
  { file: "apps/web/src/features/bench/CarriedTab.tsx", rule: "fixed", times: 1, why: "held over all pages" },
  { file: "apps/web/src/features/bench/grid/tab-grid.css", rule: "fixed", times: 1, why: "over the page" },
  { file: "apps/web/src/features/bench/web/WebViews.tsx", rule: "fixed", times: 1, why: "stays when its page goes" },
  { file: "apps/web/src/features/bench/web/in-page.ts", rule: "fixed", times: 1, why: "looks for it in a site" },
  { file: "apps/web/src/shell/fly-in.ts", rule: "fixed", times: 1, why: "flies over all pages" },
  { file: "packages/chat/src/styles.css", rule: "height", times: 2, why: "how high a menu gets, less the keyboard" },
  { file: "apps/web/src/shell/text-size.ts", rule: "fixed", times: 1, why: "a probe, never seen" },
];

/** With as many lines as before. An address has its slashes right after a colon. */
const withoutComments = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, (comment) => comment.replace(/[^\n]/g, " "));

/** What the stack says comes first, and the browser's own only where there is none: `var(--stack-…, 100svh)`. */
const NOT_AFTER_OURS = String.raw`(?<!var\(--stack-[\w-]+,[\s_]*)`;
const SAFE_AREA = new RegExp(String.raw`${NOT_AFTER_OURS}env\(\s*safe-area-inset-`, "g");
/** All of it: a part, as `50dvh` for a list in a dialog, is no page. */
const HEIGHT = new RegExp(String.raw`${NOT_AFTER_OURS}(?<![\dA-Za-z.-])100[dsl]?vh\b`, "g");
const HEIGHT_CLASS = /(?<=^|[\s:!])(?:min-|max-)?h-(?:screen|[dsl]vh)(?=[\s!]|$)/g;
const FIXED = /(?<=position:\s*)fixed\b/g;
/** As a class, or as what a style says. */
const FIXED_WORD = /(?<=^|[\s:!])fixed(?=[\s;!]|$)/g;
const STRING = /"[^"\n]*"|`[^`]*`/g;

/** Where a file breaks which rule. */
export function broken(file: string, source: string): { rule: Rule; line: number }[] {
  const code = withoutComments(source);
  const found = (rule: Rule, pattern: RegExp, text = code, from = 0) =>
    [...text.matchAll(pattern)].map(({ index }) => ({ rule, line: code.slice(0, from + index).split("\n").length }));
  const everywhere = [...found("safe-area", SAFE_AREA), ...found("height", HEIGHT)];
  if (file.endsWith(".css")) return [...everywhere, ...found("fixed", FIXED)];
  const strings = [...code.matchAll(STRING)].flatMap(({ 0: string, index }) => [
    ...found("fixed", FIXED_WORD, string.slice(1, -1), index + 1),
    ...found("height", HEIGHT_CLASS, string.slice(1, -1), index + 1),
  ]);
  return [...everywhere, ...strings];
}

if (import.meta.main) {
  const errors: string[] = [];
  const seen = new Set<string>();
  let count = 0;
  for (const [folder, rules] of Object.entries(CHECKED))
    for (const name of readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" })) {
      if (!/\.(tsx?|css)$/.test(name) || /\.(test|gen)\.tsx?$/.test(name)) continue;
      count++;
      const file = join(folder, name);
      const all = broken(file, readFileSync(join(ROOT, file), "utf8"));
      for (const rule of rules) {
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
  for (const { file, rule } of ALLOWED)
    if (!seen.has(`${file} ${rule}`)) errors.push(`${file}: is not there any more, take it out of ALLOWED`);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log(`check-pages: ${count} files hold`);
}
