import { random } from "./data";

export interface Answer {
  readonly id: number;
  readonly text: string;
}

/** A style is whole in each. */
const PIECES = [
  ..."the list keeps your place while rows above grow and a long talk opens at once internationalization".split(" "),
  ...["**nothing jumps**", "`scrollTo(id)`", "*soon*", "~~never~~", "[the docs](https://example.com/docs/lists),"],
  ...["消息列表", "上面的内容不会跳动。", "👩‍💻", "https://example.com/a/long/path?with=query", "**bold with `code`**"],
];
const CODE = [
  "const total = rows.length;",
  "function add(a: number, b: number): number {",
  "  return a + b;",
  "}",
  "",
  'console.log("a line that is much longer than a phone is wide, to see that it wraps where it has to", total);',
];

/** Made up, and the same with every run: what an answer of a model is put together from. */
export function answers(count: number): Answer[] {
  return Array.from({ length: count }, (_, id) => {
    const next = random(id * 7919 + 1);
    next();
    const pick = <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)]!;
    const some = (most: number): number => 1 + Math.floor(next() * most);
    const many = (most: number, make: () => string): string[] => Array.from({ length: some(most) }, make);
    const words = (most: number): string => many(most, () => pick(PIECES)).join(" ");
    const blocks = [
      () => words(60),
      () => words(60),
      () => `${"#".repeat(some(4))} ${words(8)}`,
      () => many(6, () => `- ${words(20)}`).join("\n"),
      () => many(6, () => `1. ${words(20)}`).join("\n"),
      () => many(3, () => `- [${pick([" ", "x"])}] ${words(12)}`).join("\n"),
      () => `- ${words(12)}\n  - ${words(12)}\n  - ${words(12)}\n- ${words(6)}`,
      () => `> ${words(30)}`,
      () => `\`\`\`ts\n${many(12, () => pick(CODE)).join("\n")}\n\`\`\``,
      () => `| Name | What it does |\n| --- | --- |\n${many(5, () => `| ${words(3)} | ${words(15)} |`).join("\n")}`,
      () => "---",
    ];
    return { id, text: [words(40), ...many(6, () => pick(blocks)()), words(30)].join("\n\n") };
  });
}
