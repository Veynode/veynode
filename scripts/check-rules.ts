/** What the checks of the pages and of their styles have in common: each rule, how often a file may break it, and why. */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dir, "..");

/** How often a file may, and why. */
export type Allowed<Rule extends string> = { file: string; rule: Rule; times: number; why: string };

/** Whether it is code or styles that are shipped. */
export const isChecked = (name: string): boolean => /\.(tsx?|css)$/.test(name) && !/\.(test|gen)\.tsx?$/.test(name);

/** Says what breaks a rule, and then ends with an error. `instead`: what to do, for each rule. */
export function report<Rule extends string>(
  check: string,
  files: { file: string; rules: Rule[] }[],
  broken: (file: string, source: string) => { rule: Rule; line: number }[],
  { instead, allowed }: { instead: Record<Rule, string>; allowed: Allowed<Rule>[] },
): void {
  const errors: string[] = [];
  const seen = new Set<Allowed<Rule>>();
  for (const { file, rules } of files) {
    const all = broken(file, readFileSync(join(ROOT, file), "utf8"));
    for (const rule of rules) {
      const here = all.filter((one) => one.rule === rule);
      const may = allowed.find((one) => one.file === file && one.rule === rule);
      if (may) seen.add(may);
      if (here.length === (may?.times ?? 0)) continue;
      const lines = here.map(({ line }) => line).join(", ");
      errors.push(
        may
          ? `${file}: ${rule} ${here.length} times (line ${lines || "none"}), and ${may.times} are allowed: ${instead[rule]}`
          : `${file}:${lines}: ${instead[rule]}`,
      );
    }
  }
  for (const one of allowed)
    if (!seen.has(one)) errors.push(`${one.file}: is not there any more, take it out of ALLOWED`);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log(`${check}: ${files.length} files hold`);
}
