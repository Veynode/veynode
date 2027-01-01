/**
 * The agent of `bun run trial`: a program that speaks ACP as the real ones do, and plays what it is told to. A line
 * of a prompt such as `/permission` plays that scene, several lines one after the other. Anything else gets a short
 * answer. The composer lists the scenes, since they are the agent's commands.
 */
import {
  agent,
  type AgentContext,
  McpOverAcpCaller,
  methods,
  ndJsonStream,
  type ContentBlock,
  type McpServer,
  type PromptResponse,
  type RequestPermissionResponse,
  type SessionConfigOption,
  type SessionUpdate,
  type ToolCallContent,
} from "@agentclientprotocol/sdk/unstable";

type Task = { id: string; type: "local_bash" | "local_agent"; title: string; since: number };
type Chat = { cwd: string; servers: McpServer[]; model: string; mode: string; turn?: AbortController; tasks?: Task[] };
type Scene = { about: string; hint?: string; play: (act: Act, rest: string) => Promise<PromptResponse | void> };
type Failure = { category: string; title: string; details?: string; resetsAt?: string };

const MODELS = { large: "Trial Large", small: "Trial Small" };
const MODES = { ask: "Ask first", auto: "Auto", plan: "Plan" };
const CONTEXT = 200_000;

const chats = new Map<string, Chat>();
const mcp = new McpOverAcpCaller();
let count = 0;
const newId = (kind: string) => `${kind}-${process.pid}-${++count}`;

const optionsOf = ({ model, mode }: Pick<Chat, "model" | "mode">): SessionConfigOption[] =>
  (
    [
      ["model", "Model", model, MODELS],
      ["mode", "Mode", mode, MODES],
    ] as const
  ).map(([id, name, currentValue, all]) => ({
    ...{ id, name, category: id, type: "select", currentValue },
    options: Object.entries(all).map(([value, label]) => ({ value, name: label })),
  }));

/** What a scene can do. Everything throws once the person presses Stop. */
class Act {
  constructor(
    readonly client: AgentContext,
    readonly sessionId: string,
    readonly chat: Chat,
    readonly signal: AbortSignal,
  ) {}

  async tell(update: SessionUpdate): Promise<void> {
    this.signal.throwIfAborted();
    await this.client.notify(methods.client.session.update, { sessionId: this.sessionId, update });
  }

  async wait(ms: number): Promise<void> {
    this.signal.throwIfAborted();
    await new Promise<void>((done, stop) => {
      const end = setTimeout(done, ms);
      this.signal.addEventListener("abort", () => (clearTimeout(end), stop(this.signal.reason)), { once: true });
    });
  }

  /** Word by word, as a model writes. */
  async say(
    text: string,
    { every = 15, kind = "agent_message_chunk" as "agent_message_chunk" | "agent_thought_chunk", under = "" } = {},
  ) {
    const messageId = newId("message");
    for (const word of text.match(/\s*\S+\s*/g) ?? []) {
      await this.tell({
        sessionUpdate: kind,
        content: { type: "text", text: word },
        messageId,
        ...(under && { _meta: parent(under) }),
      });
      await this.wait(every);
    }
  }

  async call(
    title: string,
    kind: "read" | "edit" | "execute" | "search" | "think" | "fetch",
    { ms = 400, content = [] as ToolCallContent[], input = {} as object, path = "", failed = false, under = "" } = {},
  ): Promise<void> {
    const toolCallId = newId("call");
    const meta = under ? { _meta: parent(under) } : {};
    const locations = path ? [{ path: `${this.chat.cwd}/${path}` }] : [];
    await this.tell({
      sessionUpdate: "tool_call",
      toolCallId,
      title,
      kind,
      status: "in_progress",
      rawInput: input,
      locations,
      ...meta,
    });
    await this.wait(ms);
    await this.tell({
      sessionUpdate: "tool_call_update",
      toolCallId,
      status: failed ? "failed" : "completed",
      content,
      ...meta,
    });
  }

  /** A command, whose output comes line by line. */
  async run(command: string, lines: string[], { every = 120, code = 0 } = {}): Promise<void> {
    const toolCallId = newId("call");
    const say = (update: object) => this.tell({ sessionUpdate: "tool_call_update", toolCallId, ...update });
    await this.tell({
      ...{ sessionUpdate: "tool_call", toolCallId, title: command, kind: "execute", status: "in_progress" },
      ...{ rawInput: { command }, _meta: { terminal_info: { terminal_id: toolCallId } } },
    });
    for (const line of lines) {
      await this.wait(every);
      await say({ _meta: { terminal_output_delta: { data: `${line}\r\n`, terminal_id: toolCallId } } });
    }
    await say({
      status: code ? "failed" : "completed",
      _meta: { terminal_exit: { exit_code: code, signal: null, terminal_id: toolCallId } },
    });
  }

  /** What the person chose. Undefined: nothing. */
  async ask(
    title: string,
    kind: "edit" | "execute" | "switch_mode",
    more: object,
    options = ALLOW,
  ): Promise<string | undefined> {
    const toolCall = { toolCallId: newId("call"), title, kind, status: "pending" as const, ...more };
    await this.tell({ sessionUpdate: "tool_call", ...toolCall });
    const asked = { sessionId: this.sessionId, toolCall, options };
    const answer = await this.client.request(methods.client.session.requestPermission, asked);
    const { outcome } = answer as RequestPermissionResponse;
    this.signal.throwIfAborted();
    const chosen = outcome.outcome === "selected" ? outcome.optionId : undefined;
    const status = chosen && chosen !== "no" ? "completed" : "failed";
    await this.tell({ sessionUpdate: "tool_call_update", toolCallId: toolCall.toolCallId, status });
    return chosen;
  }

  /** A tool of an MCP server of the chat, really called: most of Veynode's own cards come from its server. */
  async use(server: string, name: string, args: object): Promise<void> {
    const toolCallId = newId("call");
    await this.tell({
      ...{ sessionUpdate: "tool_call", toolCallId, title: `${server}: ${name}`, status: "in_progress" },
      rawInput: args,
    });
    const end = (status: "completed" | "failed", text: string) =>
      this.tell({ sessionUpdate: "tool_call_update", toolCallId, status, content: [words(text)] });
    try {
      const one = this.chat.servers.find((known) => known.name === server);
      if (!one || !("serverId" in one))
        throw new Error(`No server ${server}, only ${this.chat.servers.map((known) => known.name).join(", ")}`);
      const { result } = (await mcp.request(
        this.client,
        one.serverId,
        "tools/call",
        { name, arguments: args },
        { sessionId: this.sessionId, toolCallId },
      )) as { result: { isError?: boolean; content?: { type: string; text?: string }[] } };
      const text = (result.content ?? []).map((part) => part.text ?? `[${part.type}]`).join("\n");
      await end(result.isError ? "failed" : "completed", text);
    } catch (error) {
      await end("failed", error instanceof Error ? error.message : String(error));
    }
  }

  /** What goes on beside the conversation: the whole list each time, as Claude Code tells it. */
  async tasks(tasks: Task[]): Promise<void> {
    this.chat.tasks = tasks;
    await this.client.notify("_claude/sdkMessage", {
      sessionId: this.sessionId,
      message: {
        ...{ type: "system", subtype: "background_tasks_changed" },
        tasks: tasks.map(({ id, type, title, since }) => ({
          ...{ task_id: id, task_type: type, description: title, start_time: since },
        })),
      },
    });
  }
}

const parent = (toolCallId: string) => ({ claudeCode: { parentToolUseId: toolCallId } });
const words = (text: string): ToolCallContent => ({ type: "content", content: { type: "text", text } });

const ALLOW = [
  { optionId: "yes", name: "Allow", kind: "allow_once" as const },
  { optionId: "always", name: "Always allow", kind: "allow_always" as const },
  { optionId: "no", name: "Reject", kind: "reject_once" as const },
];

const LONG = `## What I found

The cart adds the tax **twice**: once in \`src/cart.ts\`, and again where the total is drawn. Both were right once; the second came with the new checkout.

| Place | Adds tax | Should |
| --- | --- | --- |
| \`totalOf\` | yes | yes |
| \`Checkout\` | yes | no |

1. Take it out of the checkout
2. Keep the test that was there
3. Add one for an empty cart

\`\`\`ts
export const totalOf = (items: Item[]) =>
  items.reduce((sum, { price, count }) => sum + price * count, 0) * (1 + TAX);
\`\`\`

> The rounding is another matter: it happens per line, so three items at 0.335 are one cent off.

See [the docs](https://example.com/tax) for how each country does it.`;

const failed = (failure: Failure): PromptResponse => ({
  stopReason: "end_turn",
  _meta: { jetbrains: { air: { sessionFailure: { severity: "error", actions: [], ...failure } } } },
});

const question = (title: string, description: string, choices: string[], isMany = false) => {
  const options = choices.map((choice) => ({ const: choice, title: choice }));
  return isMany
    ? { type: "array", title, description, items: { anyOf: options } }
    : { type: "string", title, description, oneOf: options };
};

const SCENES: Record<string, Scene> = {
  text: { about: "A long answer with a table, code and a list", play: (act) => act.say(LONG) },
  huge: {
    about: "A very long answer, written fast",
    play: (act) => act.say(Array.from({ length: 30 }, () => LONG).join("\n\n"), { every: 1 }),
  },
  think: {
    about: "Thoughts, then an answer",
    play: async (act) => {
      await act.say(
        "The total is off by the tax. Either it is added twice, or the price has it already. I look at the cart first.",
        { every: 60, kind: "agent_thought_chunk" },
      );
      await act.say("The price has no tax yet, so it is added twice.");
    },
  },
  tools: {
    about: "Reading, searching, a change with its diff, and a command with output",
    play: async (act) => {
      await act.say("I look at the cart first.");
      await act.call("Read src/cart.ts", "read", { path: "src/cart.ts", input: { file_path: "src/cart.ts" } });
      await act.call("Search for totalOf", "search", {
        input: { pattern: "totalOf" },
        content: [words("src/cart.ts:5\nsrc/checkout.ts:3")],
      });
      await act.call("Edit src/checkout.ts", "edit", {
        path: "src/checkout.ts",
        content: [
          {
            ...{ type: "diff", path: `${act.chat.cwd}/src/checkout.ts` },
            oldText: "  const total = totalOf(items) * (1 + TAX);\n  return total;\n",
            newText: "  return totalOf(items);\n",
          },
        ],
      });
      await act.run("bun test", [
        "bun test v1.4.2",
        "",
        "src/cart.test.ts:",
        "✓ adds the tax once",
        "✓ is nothing for an empty cart",
        "",
        " 2 pass",
        " 0 fail",
      ]);
      await act.say("The tax is added once now, and both tests pass.");
    },
  },
  fail: {
    about: "A command and a tool that fail",
    play: async (act) => {
      await act.run("bun test", ["src/cart.test.ts:", "✗ adds the tax once", "  Expected: 11", "  Received: 12.1"], {
        code: 1,
      });
      await act.call("Fetch https://example.com/tax", "fetch", { failed: true, content: [words("404 Not Found")] });
      await act.say("The test fails, and the page with the rates is gone.");
    },
  },
  permission: {
    about: "Asks whether it may run a command",
    play: async (act) => {
      const command = "git push origin main";
      const chosen = await act.ask(command, "execute", { rawInput: { command, description: "Push the fix" } });
      await act.say(chosen && chosen !== "no" ? "Pushed." : "Then I leave it here.");
    },
  },
  question: {
    about: "Asks two questions with choices",
    play: async (act) => {
      const answer = await act.client.request(methods.client.elicitation.create, {
        ...{ mode: "form", sessionId: act.sessionId, message: "Please answer the following questions." },
        requestedSchema: {
          type: "object",
          properties: {
            question_0: question("Rounding", "Where should the total be rounded?", ["Per line", "Once, at the end"]),
            question_0_custom: { type: "string", title: "Other" },
            question_1: question("Countries", "Which countries matter now?", ["Germany", "Austria", "Japan"], true),
            question_1_custom: { type: "string", title: "Other" },
          },
        },
      } as never);
      act.signal.throwIfAborted();
      await act.say(`I heard: \`${JSON.stringify(answer)}\``);
    },
  },
  plan: {
    about: "A plan to approve",
    play: async (act) => {
      const chosen = await act.ask(
        "Ready to code?",
        "switch_mode",
        { content: [words(LONG)], rawInput: { plan: LONG } },
        [
          { optionId: "auto", name: "Yes, and go on by itself", kind: "allow_always" },
          { optionId: "ask", name: "Yes, and ask before changes", kind: "allow_once" },
          { optionId: "no", name: "No, keep planning", kind: "reject_once" },
        ],
      );
      await act.say(chosen && chosen !== "no" ? "I begin with the checkout." : "What should be different?");
    },
  },
  todo: {
    about: "A list of steps that it works off",
    play: async (act) => {
      const steps = ["Find where the tax is added", "Take it out of the checkout", "Test an empty cart"];
      for (let done = 0; done <= steps.length; done++) {
        const status = (i: number) => (i < done ? "completed" : i === done ? "in_progress" : "pending");
        const entries = steps.map(
          (content, i) => ({ content, priority: "medium" as const, status: status(i) }) as const,
        );
        await act.tell({ sessionUpdate: "plan", entries });
        if (steps[done]) await act.call(steps[done]!, "think", { ms: 1200 });
      }
      await act.say("All three are done.");
    },
  },
  subagent: {
    about: "A subagent with steps of its own",
    play: async (act) => {
      const toolCallId = newId("call");
      const claudeCode = { toolName: "Agent" };
      await act.tell({
        ...{
          sessionUpdate: "tool_call",
          toolCallId,
          title: "Review the checkout",
          kind: "think",
          status: "in_progress",
        },
        rawInput: {
          description: "Review the checkout",
          prompt: "Read src/checkout.ts and say what is wrong.",
          subagent_type: "Explore",
        },
        _meta: { claudeCode },
      });
      await act.call("Read src/checkout.ts", "read", { ms: 1500, under: toolCallId });
      await act.call("Search for TAX", "search", { ms: 1500, under: toolCallId });
      await act.tell({
        ...{ sessionUpdate: "tool_call_update", toolCallId, status: "completed", _meta: { claudeCode } },
        content: [words("The checkout adds the tax a second time.")],
      });
      await act.say("The subagent found it: the checkout adds the tax again.");
    },
  },
  tasks: {
    about: "Two things that go on in the background after the turn, until they are stopped",
    play: async (act) => {
      await act.tasks([
        { id: newId("task"), type: "local_bash", title: "bun run dev", since: Date.now() },
        { id: newId("task"), type: "local_agent", title: "Look for other places with tax", since: Date.now() },
      ]);
      await act.say("The dev server and a subagent go on in the background.");
    },
  },
  usage: {
    about: "How full the context is, in percent",
    hint: "90",
    play: async (act, rest) => {
      const used = Math.round(((Number.parseFloat(rest) || 90) / 100) * CONTEXT);
      await act.tell({ sessionUpdate: "usage_update", used, size: CONTEXT });
      await act.say("The context says so now.");
    },
  },
  work: {
    about: "Works until it is stopped",
    play: async (act) => {
      for (let i = 1; ; i++) {
        await act.call(`Read part ${i}`, "read", { ms: 2000 });
        await act.say(`Part ${i} is clear. `);
      }
    },
  },
  silent: {
    about: "Says nothing for some seconds, then answers",
    hint: "30",
    play: async (act, rest) => {
      await act.wait((Number.parseFloat(rest) || 30) * 1000);
      await act.say("Now I have it.");
    },
  },
  limit: {
    about: "The account's limit is reached, for two hours",
    play: async () =>
      failed({
        category: "limit",
        title: "Limit reached",
        resetsAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
      }),
  },
  signedout: {
    about: "Nobody is signed in to the agent",
    play: async () => failed({ category: "access", title: "Not signed in", details: "Sign in to go on" }),
  },
  offline: {
    about: "The agent does not reach its maker",
    play: async () =>
      failed({ category: "connection", title: "No connection", details: "getaddrinfo ENOTFOUND api.example.com" }),
  },
  overloaded: {
    about: "The maker's servers have too much to do",
    play: async () => failed({ category: "service", title: "Overloaded", details: "529 Overloaded" }),
  },
  crash: {
    about: "The agent's program ends in the middle",
    play: async (act) => (await act.say("I look at"), process.exit(1)),
  },
  secret: {
    about: "Veynode's card for a secret",
    play: (act) =>
      act.use("veynode", "ask_secret", {
        ...{ what: "The key of the shop", reason: "The tests call the shop" },
        ...{ command: "sh -c 'test -n \"$SHOP_KEY\" && echo It is there'", variable: "SHOP_KEY" },
      }),
  },
  handover: {
    about: "Veynode's card for what only the person can do",
    play: (act) =>
      act.use("veynode", "hand_over", {
        ...{ task: "Sign in to the shop", reason: "Only you have the password", until: "Your orders are shown" },
      }),
  },
  call: {
    about: "Calls any tool of an MCP server",
    hint: 'veynode list_tabs {"…": "…"}',
    play: async (act, rest) => {
      const [, server = "", tool = "", args] = /^(\S+)\s+(\S+)\s*(.*)$/.exec(rest) ?? [];
      await act.use(server, tool, args ? (JSON.parse(args) as object) : {});
    },
  },
};

const availableCommands = Object.entries(SCENES).map(([name, { about, hint }]) => ({
  ...{ name, description: about },
  ...(hint && { input: { hint } }),
}));

/** The person's own words, without what Veynode adds for the agent. */
const askedIn = (prompt: ContentBlock[]) =>
  prompt
    .flatMap((block) =>
      block.type === "text" && !(block._meta?.veynode as { agents?: boolean } | undefined)?.agents ? block.text : [],
    )
    .join("\n");

async function play(act: Act, text: string): Promise<PromptResponse> {
  // Veynode asks in a session of its own what a chat is to be called.
  if (text.includes("<conversation>")) await act.say("Tax in the checkout");
  else {
    const scenes = [...text.matchAll(/^\/(\w+)[ \t]*(.*)$/gm)].filter(([, name]) => Object.hasOwn(SCENES, name!));
    for (const [, name, rest] of scenes) {
      const answer = await SCENES[name!]!.play(act, rest!);
      if (answer) return answer;
    }
    if (scenes.length === 0) await act.say("This is the trial agent. Write `/` to see what it can play.");
  }
  return { stopReason: "end_turn" };
}

const begin = (
  client: AgentContext,
  sessionId: string,
  { cwd, mcpServers = [] }: { cwd: string; mcpServers?: McpServer[] },
) => {
  const chat = { cwd, servers: mcpServers, model: "large", mode: "ask" };
  chats.set(sessionId, chat);
  setTimeout(
    () =>
      void client.notify(methods.client.session.update, {
        sessionId,
        update: { sessionUpdate: "available_commands_update", availableCommands },
      }),
    50,
  );
  return { configOptions: optionsOf(chat) };
};

// For `bun run trial play /`.
if (process.argv.includes("--list")) {
  for (const [name, { about, hint }] of Object.entries(SCENES))
    console.log(`/${name}${hint ? ` ${hint}` : ""}`.padEnd(40), about);
  process.exit(0);
}

const raw = { parse: (params: unknown) => params as never };
agent({ name: "trial" })
  .onNotification(methods.agent.mcp.message, mcp.handleNotification)
  .onRequest(methods.agent.initialize, () => ({
    protocolVersion: 1,
    agentCapabilities: {
      ...{ loadSession: true, promptCapabilities: { image: true, embeddedContext: true } },
      ...{ mcpCapabilities: { acp: true }, sessionCapabilities: { resume: {}, additionalDirectories: {} } },
    },
    _meta: { steering: { supported: true } },
  }))
  .onRequest(methods.agent.session.new, ({ params, client }) => {
    const sessionId = newId(`trial-${Date.now()}`);
    return { sessionId, ...begin(client, sessionId, params) };
  })
  .onRequest(methods.agent.session.resume, ({ params, client }) => begin(client, params.sessionId, params))
  .onRequest(methods.agent.session.load, ({ params, client }) => begin(client, params.sessionId, params))
  .onRequest(methods.agent.session.setConfigOption, ({ params: { sessionId, configId, value } }) => {
    const chat = chats.get(sessionId)!;
    if (configId === "model" || configId === "mode") chat[configId] = String(value);
    return { configOptions: optionsOf(chat) };
  })
  // What is written meanwhile waits for the next turn, unless it works on and on.
  .onRequest("_session/steering", raw, () => ({ outcome: "promptRequired" }))
  .onRequest("_session/async_task/stop", raw, async ({ params, client }) => {
    const { sessionId, asyncTaskId } = params as { sessionId: string; asyncTaskId: string };
    const chat = chats.get(sessionId)!;
    const left = (chat.tasks ?? []).filter(({ id }) => id !== asyncTaskId);
    await new Act(client, sessionId, chat, new AbortController().signal).tasks(left);
    return { stopped: true };
  })
  .onNotification(methods.agent.session.cancel, ({ params }) => chats.get(params.sessionId)?.turn?.abort())
  .onRequest(methods.agent.session.prompt, async ({ params: { sessionId, prompt }, client }) => {
    const chat = chats.get(sessionId)!;
    const turn = (chat.turn = new AbortController());
    try {
      return await play(new Act(client, sessionId, chat, turn.signal), askedIn(prompt));
    } catch (error) {
      if (turn.signal.aborted) return { stopReason: "cancelled" };
      throw error;
    }
  })
  .connect(
    ndJsonStream(
      new WritableStream({ write: (chunk) => void process.stdout.write(chunk) }),
      Bun.stdin.stream() as ReadableStream<Uint8Array<ArrayBuffer>>,
    ),
  );
