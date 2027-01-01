/** Written by React, so each tag is closed and each `<` in a text is `&lt;`. */
const PIECES = /<!--.*?-->|<(\/?)([a-z][a-z0-9-]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gis;
const ALONE = new Set(["img", "br", "hr", "input", "source", "wbr", "link", "meta"]);
/** What only shows or does something. */
const LEFT_OUT = new Set(["svg", "script", "style", "button", "iframe", "video", "audio", "canvas", "template"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

type Node = { tag: string; attrs: string; kids: (Node | string)[] };

const plain = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) =>
    name ? (ENTITIES[name] ?? all) : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
  );
const attr = (attrs: string, name: string) => {
  const found = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "i").exec(attrs);
  return found && plain(found[1]!);
};

function treeOf(html: string): Node {
  const root: Node = { tag: "", attrs: "", kids: [] };
  const open = [root];
  for (const [, end, name, attrs = "", text] of html.matchAll(PIECES)) {
    const into = open.at(-1)!;
    if (text !== undefined) into.kids.push(plain(text));
    else if (name && end) {
      if (open.length > 1) open.pop();
    } else if (name) {
      const node: Node = { tag: name.toLowerCase(), attrs, kids: [] };
      into.kids.push(node);
      if (!ALONE.has(node.tag) && !attrs.endsWith("/")) open.push(node);
    }
  }
  return root;
}

const isHidden = ({ tag, attrs }: Node) =>
  LEFT_OUT.has(tag) || attr(attrs, "aria-hidden") === "true" || /(?:^|\s)hidden(?:[\s=]|$)/.test(attrs);
const rawOf = (node: Node | string): string =>
  typeof node === "string" ? node : node.tag === "br" ? "\n" : node.kids.map(rawOf).join("");
/** In one line. */
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The words of a page as Markdown, for programs that read it: the same that a person reads there, without what frames,
 * pictures and buttons are for.
 */
export function markdownOf(html: string, origin: string): string {
  const blocksOf = (kids: Node["kids"]): string[] => {
    const blocks: string[] = [];
    let line = "";
    const endLine = () => {
      if (oneLine(line)) blocks.push(oneLine(line));
      line = "";
    };
    for (const kid of kids) {
      const inLine = inLineOf(kid);
      if (inLine !== undefined) line += inLine;
      else {
        endLine();
        blocks.push(...blockOf(kid as Node));
      }
    }
    endLine();
    return blocks;
  };

  /** Undefined for what stands on lines of its own. */
  const inLineOf = (node: Node | string): string | undefined => {
    if (typeof node === "string") return node;
    if (isHidden(node) || node.tag === "img") return "";
    if (node.tag === "br") return " ";
    if (node.tag === "code") return `\`${oneLine(rawOf(node))}\``;
    if (!["a", "b", "strong", "em", "i", "span", "small", "sup", "sub", "kbd", "time", "label"].includes(node.tag))
      return undefined;
    const parts = node.kids.map(inLineOf);
    if (parts.includes(undefined)) return undefined;
    const text = parts.join("");
    const words = oneLine(text);
    if (!words) return text && " ";
    const around = (made: string) => (/^\s/.test(text) ? " " : "") + made + (/\s$/.test(text) ? " " : "");
    if (node.tag === "b" || node.tag === "strong") return around(`**${words}**`);
    const href = node.tag === "a" && attr(node.attrs, "href");
    return href && !href.startsWith("#") ? around(`[${words}](${new URL(href, origin).href})`) : text;
  };

  const listOf = (node: Node) =>
    node.kids
      .filter((kid): kid is Node => typeof kid !== "string" && kid.tag === "li")
      .map((item) => blocksOf(item.kids).join("\n"))
      .filter(Boolean)
      .map((text, n) => {
        const mark = node.tag === "ol" ? `${n + 1}. ` : "- ";
        return mark + text.replaceAll("\n", `\n${" ".repeat(mark.length)}`);
      })
      .join("\n");

  const tableOf = (node: Node) => {
    const rows: string[][] = [];
    const find = ({ kids }: Node) => {
      for (const kid of kids) {
        if (typeof kid === "string") continue;
        if (kid.tag !== "tr") find(kid);
        else
          rows.push(
            kid.kids
              .filter((cell): cell is Node => typeof cell !== "string")
              .map((cell) => blocksOf(cell.kids).join(" ").replaceAll("\n", " ").replaceAll("|", "\\|")),
          );
      }
    };
    find(node);
    const [head, ...rest] = rows;
    if (!head) return "";
    return [head, head.map(() => "---"), ...rest].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
  };

  const blockOf = (node: Node): string[] => {
    const heading = /^h([1-6])$/.exec(node.tag);
    const one = (text: string) => (text ? [text] : []);
    if (heading) return one(oneLine(rawOf(node))).map((text) => `${"#".repeat(Number(heading[1]))} ${text}`);
    if (node.tag === "ul" || node.tag === "ol") return one(listOf(node));
    if (node.tag === "table") return one(tableOf(node));
    if (node.tag === "pre") return [`\`\`\`\n${rawOf(node).replace(/\n$/, "")}\n\`\`\``];
    // A line to paste, with its button to copy it (Command.tsx).
    if (/\bcmd\b/.test(attr(node.attrs, "class") ?? ""))
      return one(oneLine(node.kids.map((kid) => inLineOf(kid) ?? "").join(""))).map(
        (text) => `\`\`\`\n${text}\n\`\`\``,
      );
    if (node.tag === "summary") return one(oneLine(rawOf(node))).map((text) => `### ${text}`);
    if (node.tag === "dt") return one(oneLine(rawOf(node))).map((text) => `**${text}**`);
    const blocks = blocksOf(node.kids);
    // A card that is a link as a whole: its heading gets the address.
    const href = node.tag === "a" && attr(node.attrs, "href");
    const title = href && /^(#+) (.*)$/.exec(blocks[0] ?? "");
    return title ? [`${title[1]} [${title[2]}](${new URL(href, origin).href})`, ...blocks.slice(1)] : blocks;
  };

  return `${blocksOf(treeOf(html).kids).join("\n\n")}\n`;
}

/** A whole page: its `<main>`, with where it is from and of when. Undefined when it is not for search engines. */
export function markdownOfPage(page: string, origin: string): string | undefined {
  const main = /<main\b.*<\/main>/s.exec(page)?.[0];
  const url = /<link\b[^>]*rel="canonical"[^>]*href="([^"]*)"/.exec(page)?.[1];
  if (!main || !url) return undefined;
  const changed = /"dateModified":"([\d-]+)"/.exec(page)?.[1];
  return `Source: ${url}${changed ? `\nUpdated: ${changed}` : ""}\n\n${markdownOf(main, origin)}`;
}
