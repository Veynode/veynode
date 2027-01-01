import type { CallToolResult, Tool } from "@modelcontextprotocol/client";
import { type ContentBlock, stepPicture, type ToolCallContent, type ToolCallUpdate } from "@veynode/protocol";

import { VEYNODE } from "../mcp/servers";
import { COMMAND_SAID, type CommandShown, RUN_IN_TERMINAL } from "../mcp/command-tool";
import { RECORD_PAGE } from "../mcp/film-tool";
import { USE_OPEN_APP } from "../mcp/open-app-tool";
import { LIST_REMOTE_TOOLS, USE_REMOTE_TOOL } from "../mcp/remote-tools";
import { SHOW_RESULT } from "../mcp/show-tool";
import type { OwnServer } from "../mcp/veynode";
import { AppSteps } from "./app-steps";
import { parentOf } from "./outline";

/** As Claude Code and Codex call one, `veynode: read_page`, and as OpenCode does, `veynode_read_page`. */
const NAME = new RegExp(`^${VEYNODE}(?:: |_)(\\w+)$`);

/** OpenCode writes a script that calls tools, as `tools.veynode.read_page({ … })`, and each step of its is one. */
const SCRIPT = "execute";

/**
 * The agent's calls of Veynode's own tools, as the chat is to have them. An agent tells the name of the tool, and of a
 * picture only where it put it: here each call has the tool's title, and what the tool gave. Of the other calls those
 * that read a file show its picture in their step.
 */
export class OwnCalls {
  #tools: Tool[] = [];
  readonly #apps = new AppSteps();
  /** The calls that go on. */
  readonly #calls = new Map<string, { tool: Tool; about: string | undefined; does: string | undefined }>();
  /** The calls that read a file and go on. Only their first word may say that they do. */
  readonly #reads = new Set<string>();
  /** What came of them, until the agent says so too. */
  readonly #gave = new Map<string, { content: CallToolResult["content"]; show: boolean }>();
  /** The pictures and files that the agent shows the person, until they are in the chat. */
  #shown: ContentBlock[] = [];

  /** The server for a new process of the agent, which hears nothing of the calls before. */
  of(own: OwnServer): OwnServer {
    this.#tools = own.tools;
    this.#calls.clear();
    this.#gave.clear();
    this.#reads.clear();
    this.#shown = [];
    return {
      ...own,
      call: async (name, args, calling) => {
        const { toolCallId } = calling ?? {};
        const result = await own.call(name, args, calling);
        this.#apps.learn(name, args, result.content.map((one) => (one.type === "text" ? one.text : "")).join("\n"));
        if (name === SHOW_RESULT || name === RECORD_PAGE) {
          // The agent knows what it shows: a picture would only fill its context.
          const { content, ...rest } = result;
          for (const block of content)
            this.#shown.push(...(block.type === "resource_link" ? linkOf(block) : pictureOf(block)));
          const said = content.filter(({ type }) => type === "text");
          if (toolCallId !== undefined) this.#gave.set(toolCallId, { content: said, show: false });
          return { ...rest, content: said };
        }
        const show = args.show === true;
        if (toolCallId !== undefined) this.#gave.set(toolCallId, { content: result.content, show });
        // Over HTTP nobody says which step it belongs to (mcp/entry.ts).
        else if (show) this.#shown.push(...result.content.flatMap(pictureOf));
        return { ...result, content: result.content.map(withoutShown) };
      },
    };
  }

  /** What the agent says of a call. That of another tool stays as it is, but for the pictures it read. */
  told<T extends ToolCallUpdate>(call: T): T {
    const { toolCallId, title, kind, rawInput, status } = call;
    const named = this.#tools.find(({ name }) => name === NAME.exec(title ?? "")?.[1]);
    const known = this.#calls.get(toolCallId);
    const tool = named ?? known?.tool;
    if (!tool) {
      const does = title === SCRIPT ? this.#titleOf(rawInput) : undefined;
      return does === undefined ? this.#read(call) : { ...call, title: does };
    }
    const isCommand = tool.name === RUN_IN_TERMINAL;
    const said = (
      REMOTE.has(tool.name)
        ? aboutRemote
        : tool.name === USE_OPEN_APP
          ? aboutOpenApp
          : isCommand
            ? aboutCommand
            : aboutOf
    )(rawInput);
    const about = said ?? known?.about;
    this.#calls.set(toolCallId, { tool, about, does: known?.does });
    const step =
      rawInput && this.#apps.isOne(tool.name) ? this.#apps.told(tool.name, argumentsIn(rawInput)) : undefined;
    const does = step?.title && `${step.title}${onComputer(argumentsIn(rawInput).computer)}`;
    if (does) this.#calls.set(toolCallId, { tool, about, does });
    const words = does ?? known?.does ?? (isCommand ? (about ?? tool.title) : `${tool.title}${about ?? ""}`);
    const command = isCommand ? record(argumentsIn(rawInput)) : {};
    const mine: T = {
      ...call,
      ...((title || said || does) && { title: words }),
      ...(step && { _meta: { ...call._meta, veynode: { ...record(call._meta?.veynode), uses: step.uses } } }),
      // To Codex each is a command.
      ...(kind && { kind: isCommand ? ("execute" as const) : ("other" as const) }),
      ...(typeof command.command === "string" && { rawInput: asCommand(command) }),
    };
    if (status !== "completed" && status !== "failed") return mine;
    const gave = this.#gave.get(toolCallId);
    this.#calls.delete(toolCallId);
    this.#gave.delete(toolCallId);
    // Codex has all of it in there, and the log would have each picture twice.
    if (!gave) return mine;
    const ran = gave.content.map((block) => block._meta?.[COMMAND_SAID] as CommandShown | undefined).find(Boolean);
    const veynode = ran && { veynode: { ...record(mine._meta?.veynode), terminal: ran.tab } };
    if (isCommand) {
      const text = gave.content.map((block) => (block.type === "text" ? block.text : "")).join("\n");
      // Without that, it says why nothing ran.
      if (!ran)
        return { ...mine, content: [{ type: "content", content: { type: "text", text } }], rawOutput: undefined };
      const printed = { terminal_output: { data: ran.output } };
      const exit = ran.code !== undefined && { terminal_exit: { exit_code: ran.code } };
      return { ...mine, content: [], rawOutput: undefined, _meta: { ...mine._meta, ...veynode, ...printed, ...exit } };
    }
    // What a subagent shows stays with its work.
    const isShown = (block: Block) => gave.show && block.type === "image" && parentOf(call) === undefined;
    this.#shown.push(...gave.content.filter(isShown).flatMap(pictureOf));
    const content = gave.content.filter((block) => !isShown(block)).flatMap(partOf);
    return { ...mine, content, rawOutput: undefined, ...(veynode && { _meta: { ...mine._meta, ...veynode } }) };
  }

  /** The person sees what the agent looks at. Pictures of all other tools are for the agent alone. */
  #read<T extends ToolCallUpdate>(call: T): T {
    const { toolCallId, kind, status, content } = call;
    if (kind) this.#reads[kind === "read" ? "add" : "delete"](toolCallId);
    const reads = this.#reads.has(toolCallId);
    if (status === "completed" || status === "failed") this.#reads.delete(toolCallId);
    if (!reads || !content?.some(isPicture)) return call;
    return { ...call, content: content.map((part) => (isPicture(part) ? stepPicture(part.content) : part)) };
  }

  /** What a script does, by the titles of the tools it calls. Not when it calls those of others too. */
  #titleOf(rawInput: unknown): string | undefined {
    const { code } = record(rawInput);
    if (typeof code !== "string") return undefined;
    const names = new Set<string>();
    for (const [, server, name] of code.matchAll(/\btools\.(\w+)\.(\w+)\s*\(/g)) {
      if (server !== VEYNODE) return undefined;
      names.add(name!);
    }
    const titles = [...names].flatMap((name) => this.#tools.find((tool) => tool.name === name)?.title ?? []);
    const [first, ...others] = titles;
    if (first === undefined) return undefined;
    const about = others.length === 0 ? aboutOf({ url: /\burl:\s*["'`]([^"'`]+)/.exec(code)?.[1] }) : undefined;
    return `${[first, ...others.map((one) => one[0]!.toLowerCase() + one.slice(1))].join(", ")}${about ?? ""}`;
  }

  /** What the agent shows that stand in the chat by themselves, once. */
  takeShown(): ContentBlock[] {
    const shown = this.#shown;
    this.#shown = [];
    return shown;
  }
}

/** Codex has them in there, and the name of our own tool beside them. What goes to a tool on another computer is called so too. */
function argumentsIn(rawInput: unknown): Record<string, unknown> {
  const input = record(rawInput);
  return "arguments" in input && !("computer" in input) ? record(input.arguments) : input;
}

const onComputer = (computer: unknown) => (typeof computer === "string" && computer ? ` on ${computer}` : "");

/** What the call is about, where it says that in a word: the place of a page or an app, and on which other computer. */
function aboutOf(rawInput: unknown): string | undefined {
  const { url, app, computer } = argumentsIn(rawInput);
  const what = typeof url === "string" && URL.canParse(url) ? new URL(url).host : app;
  const about = typeof what === "string" && what ? `: ${what}` : "";
  return `${about}${onComputer(computer)}` || undefined;
}

/** As an agent says it of a command in its own shell. What goes to another computer says so, and is no plain one. */
const asCommand = ({ command, folder, computer }: Record<string, unknown>) => ({
  command,
  ...(typeof folder === "string" && folder && { cwd: folder }),
  ...(typeof computer === "string" && computer && { computer }),
});

const aboutCommand = (rawInput: unknown): string | undefined => {
  const { command, computer } = argumentsIn(rawInput);
  return typeof command === "string" && command ? `${command}${onComputer(computer)}` : undefined;
};

/** What is for the chat is not for the agent. */
function withoutShown(block: Block): Block {
  if (!block._meta || !(COMMAND_SAID in block._meta)) return block;
  const { [COMMAND_SAID]: _, ...rest } = block._meta;
  return { ...block, _meta: rest };
}

const REMOTE = new Set([LIST_REMOTE_TOOLS, USE_REMOTE_TOOL]);

/** The same for a tool on another computer: only what says which one it is, whatever else the agent has put there. */
function aboutRemote(rawInput: unknown): string | undefined {
  const { computer, server, tool } = argumentsIn(rawInput);
  const what = [tool, server].filter((one) => typeof one === "string" && one).join(" of ");
  return `${what && `: ${what}`}${onComputer(computer)}` || undefined;
}

/** The id of an App says nothing to the person. */
function aboutOpenApp(rawInput: unknown): string | undefined {
  const { tool } = argumentsIn(rawInput);
  return typeof tool === "string" && tool ? `: ${tool}` : undefined;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};

type PicturePart = { type: "content"; content: Extract<ContentBlock, { type: "image" }> };

const isPicture = (part: ToolCallContent): part is PicturePart =>
  part.type === "content" && part.content.type === "image";

type Block = CallToolResult["content"][number];

const pictureOf = (block: Block) =>
  block.type === "image" ? [{ type: "image" as const, data: block.data, mimeType: block.mimeType }] : [];

const linkOf = ({ uri, name, title, size, _meta }: Extract<Block, { type: "resource_link" }>) => [
  {
    type: "resource_link" as const,
    uri,
    name,
    ...(title && { title }),
    ...(size !== undefined && { size }),
    ...(_meta && { _meta }),
  },
];

function partOf(block: Block): ToolCallContent[] {
  if (block.type === "image") return pictureOf(block).map(stepPicture);
  return block.type === "text" ? [{ type: "content", content: { type: "text", text: asItIs(block.text) } }] : [];
}

/** The chat takes a text for Markdown, which has no lines, and what is on a page may look like some. */
function asItIs(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map(({ length }) => length));
  const fence = "`".repeat(longest + 1);
  return `${fence}\n${text}\n${fence}`;
}
