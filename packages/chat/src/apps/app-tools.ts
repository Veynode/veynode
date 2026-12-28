import { type AppResult, type AppTool, MOST_APP_TOOLS } from "@veynode/protocol"

import { isObject, type Json } from "./rpc"

/** An App has to say in this time which tools it has. */
const LIST_MS = 5000
/** One of its tools may take so long. The node waits a little longer. */
const CALL_MS = 30_000
/** An App that changes its tools at each step says so as often. */
const SETTLES_MS = 300

/** Asks the App something, and rejects after `ms`, or when its page goes. */
type AskApp = (method: string, params: Json, ms: number) => Promise<unknown>

/**
 * The tools an App has in itself, for the agent to use while it is open: the `tools` of its capabilities. The page
 * tells the node of them (`onTools`), and none once the App has ended.
 */
export class AppTools {
  private tools: AppTool[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  /** Which reading is the newest. */
  private reading = 0

  constructor(
    private readonly ask: AskApp,
    private readonly onTools: (tools: AppTool[]) => void,
  ) {}

  /** The App listens now, or has said that it has others. */
  read(ms = 0) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.list(), ms)
  }
  changed() {
    this.read(SETTLES_MS)
  }

  /** Once more what it has: of the pages that have the App open, the agent uses the one the person used last. */
  repeat() {
    if (this.tools.length > 0) this.onTools(this.tools)
  }

  /** Its page is gone. */
  end() {
    clearTimeout(this.timer)
    this.reading++
    if (this.tools.length > 0) this.tell([])
  }

  async call(name: string, args: Json): Promise<AppResult> {
    if (!this.tools.some((one) => one.name === name)) throw new Error("The App does not have this tool any more")
    const result = await this.ask("tools/call", { name, arguments: args }, CALL_MS)
    if (!isObject(result)) throw new Error("The App has said nothing that can be read")
    return result
  }

  private async list() {
    const reading = ++this.reading
    const found: AppTool[] = []
    try {
      let cursor: unknown
      do {
        const said = await this.ask("tools/list", typeof cursor === "string" ? { cursor } : {}, LIST_MS)
        if (!isObject(said) || !Array.isArray(said.tools)) break
        found.push(...said.tools.flatMap(toolOf))
        cursor = said.nextCursor
      } while (typeof cursor === "string" && found.length < MOST_APP_TOOLS)
    } catch {
      // It has said that it has some, and does not answer: those it named count.
    }
    if (reading === this.reading && (found.length > 0 || this.tools.length > 0))
      this.tell(found.slice(0, MOST_APP_TOOLS))
  }

  private tell(tools: AppTool[]) {
    this.tools = tools
    this.onTools(tools)
  }
}

function toolOf(said: unknown): AppTool[] {
  if (!isObject(said) || typeof said.name !== "string" || !said.name) return []
  const { name, title, description, inputSchema, annotations } = said
  return [
    {
      name,
      ...(typeof title === "string" && { title }),
      ...(typeof description === "string" && { description }),
      inputSchema: isObject(inputSchema) ? inputSchema : { type: "object" },
      ...(isObject(annotations) && annotations.readOnlyHint === true && { reads: true }),
    },
  ]
}
