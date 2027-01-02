import { beginning } from "@veynode/protocol/printed";

/** What the page says of a step in an app. `app`: which one. `doing`: what it is for, in the agent's words. */
export type AppStep = { title: string | undefined; uses: { app?: string; doing?: string } };

const MOST_KNOWN = 2_000;
const MOST_NAME = 60;
const PREFIX = "computer_";

/** A line of a look or of what was found: `@s1:e2 button "Save" …`. */
const THING = /(@\w+:e\d+) ([\w-]+)(?: ("(?:[^"\\]|\\.)*"))?/g;
/** A line of `computer_windows`: `w-12 Notes "Shopping" …`. */
const WINDOW = /^(\S+) (.+?) "(?:[^"\\]|\\.)*"/gm;

/**
 * Says of a call of a computer_* tool what it does in words that a person knows: a ref tells them nothing. The names are
 * from what the tools have told the agent before.
 */
export class AppSteps {
  /** What a ref is called, and the app that a window or a snapshot is of. */
  readonly #names = new Map<string, string>();
  readonly #apps = new Map<string, string>();

  isOne = (tool: string): boolean => tool.startsWith(PREFIX);

  /** `said`: what the tool gave the agent. */
  learn(tool: string, args: Record<string, unknown>, said: string): void {
    if (!this.isOne(tool)) return;
    if (tool === "computer_windows") for (const [, id, app] of said.matchAll(WINDOW)) keep(this.#apps, id!, app!);
    // A look begins with the app it is of.
    const [first = ""] = said.split("\n", 1);
    const app = this.#appOf(args) ?? (tool === "computer_look" && !/[@"]/.test(first) ? first : undefined);
    for (const [, ref, role, name] of said.matchAll(THING)) {
      if (app) keep(this.#apps, snapshotOf(ref!), app);
      keep(this.#names, ref!, name === undefined ? `a ${role}` : `“${cut(JSON.parse(name) as string)}”`);
    }
  }

  told(tool: string, args: Record<string, unknown>): AppStep {
    const app = this.#appOf(args);
    const doing = typeof args.doing === "string" && args.doing.trim() ? cut(args.doing.trim(), 80) : undefined;
    const does = this.#does(tool.slice(PREFIX.length), args, doing);
    return {
      title: does && `${does}${app ? ` in ${app}` : ""}`,
      uses: { ...(app && { app }), ...(doing && { doing }) },
    };
  }

  /** Undefined: the title of the tool says it. */
  #does(tool: string, args: Record<string, unknown>, doing: string | undefined): string | undefined {
    const it = this.#thing(args);
    const quoted = (key: string) => (typeof args[key] === "string" && args[key] ? `“${cut(args[key])}”` : undefined);
    switch (tool) {
      case "click":
        return `${args.button === "right" ? "Right-click" : "Click"}${it ? ` ${it}` : ""}`;
      // Not what it types: that is in the step.
      case "type":
        return `Type${it ? ` into ${it}` : ""}`;
      case "press":
        return typeof args.keys === "string" ? `Press ${cut(args.keys)}` : undefined;
      case "select":
        return quoted("option") && `Choose ${quoted("option")}`;
      case "find":
        return quoted("text") && `Look for ${quoted("text")}`;
      case "do":
        if (doing !== undefined) return doing;
        return Array.isArray(args.steps) && args.steps.length > 0
          ? `Do ${args.steps.length} step${args.steps.length === 1 ? "" : "s"}`
          : undefined;
      default:
        return undefined;
    }
  }

  #thing({ name, ref }: Record<string, unknown>): string | undefined {
    if (typeof name === "string" && name) return `“${cut(name)}”`;
    return typeof ref === "string" ? this.#names.get(ref) : undefined;
  }

  #appOf({ app, window, ref, inside }: Record<string, unknown>): string | undefined {
    if (typeof app === "string" && app) return app;
    const refs = [ref, inside].filter((one) => typeof one === "string").map(snapshotOf);
    return [window, ...refs].map((id) => this.#apps.get(String(id))).find(Boolean);
  }
}

const snapshotOf = (ref: string): string => ref.slice(1).split(":", 1)[0]!;
const cut = (text: string, most = MOST_NAME): string => {
  const line = text.replaceAll(/\s+/g, " ").trim();
  return line.length > most ? `${beginning(line, most)}…` : line;
};
function keep(known: Map<string, string>, id: string, what: string): void {
  known.delete(id);
  known.set(id, what);
  if (known.size > MOST_KNOWN) known.delete(known.keys().next().value!);
}
