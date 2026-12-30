/**
 * The host's side of an MCP App (spec 2026-01-26, SEP-1865): JSON-RPC over postMessage. Pure:
 * it is handed messages and posts replies, and knows nothing of iframes, so it is tested as is.
 *
 * What an App may do is not decided here: its handlers ask the node, which knows the tools.
 */
import type { AppResult, AppTool, FileSelection } from "@veynode/protocol"

import { AppTools } from "./app-tools"
import { downloadsOf, fileOfResource, filesNamedIn, picturesOf } from "./downloads"
import { FAILED, INVALID, isObject, type Json, NOT_FOUND, RpcError, textOf } from "./rpc"
import type { ViewState } from "./view-state"

export type ChatApp = {
  id: string
  /** What a person calls it ("Price preview"), and the MCP server it comes from. Drawn by us, never by the App. */
  title: string
  server: string
  input: Record<string, unknown>
  /** It may save the file it was opened for. */
  writable?: true | undefined
  /** The agent still writes `input`: this is as far as it has come. */
  partial?: true | undefined
  /** The agent's call that brought it, and the tool. One of Veynode's own has none. */
  call?: { id: string; tool: string } | undefined
  /** Undefined while the tool works; null when it was stopped or failed. */
  result?: AppResult | null | undefined
}

/** All that a file is to hold, as text or in base64. */
type FileWrite = { text: string } | { blob: string }

/** A file on the chat's computer that goes along with the next words, or what is selected in it. */
type GivenFile = { path: string; text?: undefined } | FileSelection

/** An edit the agent made in the conversation: the part of a file it changed, or all of it. */
export type ChatEdit = { oldText: string | null; newText: string }

export type AppHandlers = {
  /** The App has started, and can be looked at. Again each time its page loads. */
  onReady?: (() => void) | undefined
  /** The App calls a tool of its server. Rejected when it may not, or the person says no. */
  onCall: (tool: string, args: Record<string, unknown>) => Promise<AppResult>
  onRead: (uri: string) => Promise<AppResult>
  /**
   * It saves the file it was opened for. `version`: of the one it has read; the answer has the new one. Undefined: here
   * it cannot.
   */
  onWrite?: ((uri: string, content: FileWrite, version: string) => Promise<{ version: string }>) | undefined
  /** What the agent should know with the next message; each one replaces the last. */
  onNote: (text: string | null) => void
  /** The App wants to say something for the person, or to show it: one of the two may be empty. */
  onMessage: (text: string, pictures: File[]) => void | Promise<void>
  /** It gives the chat files that its server has made, by their addresses. Undefined: here it cannot. */
  onNamedFiles?: ((uris: string[]) => Promise<void>) | undefined
  /** Only ever an http or https address. */
  onLink: (url: string) => void
  /** The App has files for the person to keep. */
  onSave: (files: File[]) => void
  /** So many px high is what it shows. It says so again whenever that changes. */
  onSize?: ((height: number) => void) | undefined
  /** It wants all the room there is. Whether it gets that. */
  onExpand?: (() => boolean) | undefined
  /** It says itself how it can be shown. Never empty. */
  onModes?: ((modes: string[]) => void) | undefined
  /** It wants to go. Whether it does is not its to say. */
  onClose?: (() => void) | undefined
  /** The tools it has in itself, for the agent. None: it has ended, or has taken them away. */
  onTools?: ((tools: AppTool[]) => void) | undefined
  /** What its frame was given of what it asked for, by the spec's names. */
  given?: (() => Json) | undefined
  /** A field in it has got the focus, or lost it. Only Veynode's own Apps say so. */
  onTyping?: ((typing: boolean) => void) | undefined
  /** It has no storage of its own, and this is a change to what we keep for it. Null: the text is gone, or all of them. */
  onStored?: ((key: string | null, value: string | null) => void) | undefined
  /** Keeps its state with the chat, for every device. Undefined: nobody does. */
  state?: (() => ViewState | undefined) | undefined
  /** The texts of what the agent changed in a file. Undefined: this App is told of no changes. */
  onEdits?: ((path: string) => Promise<ChatEdit[]> | undefined) | undefined
  /** The person gives these to the chat. Undefined: from this App they cannot. */
  onFiles?: ((files: GivenFile[]) => void) | undefined
}

const isTextOrNull = (v: unknown): v is string | null => v === null || typeof v === "string"

/** How long an App has to put its things away. */
const TEARDOWN_MS = 500
/** Many Apps say that they are initialized and only then, once React has drawn, begin to listen. */
const LISTENS_MS = 100
/** Out of sight for less it is told nothing: the person may only have looked at something else. */
const COVERED_MS = 1000

export class AppBridge {
  /** It has shaken hands, and listens. */
  ready = false
  /** It has shaken hands, and is about to listen. */
  private listening: ReturnType<typeof setTimeout> | undefined
  /** What the tool got went out whole, and its result: there is one of each for each start of the App. */
  private toldInput = false
  private told = false
  /** What changed after the App was told all and before it listens. */
  private missed: Json = {}
  /** What it is told of whether the person can see it. */
  private shown = true
  private covering: ReturnType<typeof setTimeout> | undefined
  /** What we have asked the App and it has not answered. */
  private readonly asked = new Map<string, { answer: (message: Json) => void; giveUp: () => void }>()
  private asks = 0
  private readonly tools: AppTools
  private hasTools = false
  /** Which start of its page this is. */
  load = 0
  /** By address, which version of its file the App has. */
  private readonly versions = new Map<string, string>()
  /** One after another: the second takes the version that the first has made. */
  private saving: Promise<unknown> = Promise.resolve()

  constructor(
    private app: ChatApp,
    private readonly handlers: AppHandlers,
    private readonly post: (message: Json) => void,
    /** theme, styles, displayMode, containerDimensions, … read when the App asks. */
    private readonly context: () => Json,
  ) {
    this.tools = new AppTools(
      (method, params, ms) => this.ask(method, params, ms),
      (tools) => this.handlers.onTools?.(tools),
    )
  }

  /** The tool may still have been working when the App started. */
  update(app: ChatApp) {
    this.app = app
    if (this.ready) this.tellTool()
  }

  /** Only changed fields are sent; nothing goes out before the App says it is initialized. */
  contextChanged(patch: Json) {
    if (this.ready) this.notify("ui/notifications/host-context-changed", patch)
    else this.missed = { ...this.missed, ...patch }
  }

  /**
   * Whether the person can see the place it is in. A browser says nothing of that to a frame that another page only lies
   * over, and goes on drawing it. Nor has the spec anything for it, so other hosts do not tell.
   */
  setShown(shown: boolean) {
    clearTimeout(this.covering)
    if (shown === this.shown) return
    const tell = () => {
      this.shown = shown
      this.contextChanged({ "veynode/shown": shown })
    }
    if (shown) tell()
    else this.covering = setTimeout(tell, COVERED_MS)
  }

  /** Its frame loads again: it hears nothing until it has shaken hands. */
  restart() {
    this.load++
    this.silence()
  }

  /** Before its frame goes: done when the App says so, or does not answer. */
  teardown(): Promise<void> {
    const { ready } = this
    clearTimeout(this.covering)
    this.silence()
    if (!ready) return Promise.resolve()
    return this.ask("ui/resource-teardown", {}, TEARDOWN_MS).then(
      () => {},
      () => {},
    )
  }

  /** The agent uses a tool that the App has in itself. */
  callTool(name: string, args: Json): Promise<AppResult> {
    return this.tools.call(name, args)
  }

  /** The person has used it on this page. */
  used() {
    this.tools.repeat()
  }

  /** Rejected when the App says no, does not answer in time, or its page goes. */
  private ask(method: string, params: Json, ms: number): Promise<unknown> {
    // An App has numbers for what it asks itself.
    const id = `veynode-${++this.asks}`
    return new Promise<unknown>((resolve, reject) => {
      const end = (then: () => void) => {
        clearTimeout(late)
        this.asked.delete(id)
        then()
      }
      const fail = (why: string) => end(() => reject(new Error(why)))
      const late = setTimeout(() => fail("The App has not answered"), ms)
      this.asked.set(id, {
        answer: ({ result, error }) =>
          error === undefined
            ? end(() => resolve(result))
            : fail(isObject(error) && typeof error.message === "string" ? error.message : "The App could not do this"),
        giveUp: () => fail("The App was closed"),
      })
      this.post({ jsonrpc: "2.0", id, method, params })
    })
  }

  async receive(data: unknown): Promise<void> {
    if (!isObject(data) || data.jsonrpc !== "2.0") return
    if (data.method === undefined && typeof data.id === "string") return this.asked.get(data.id)?.answer(data)
    if (typeof data.method !== "string") return
    const params = isObject(data.params) ? data.params : {}
    const id = data.id
    if (typeof id !== "string" && typeof id !== "number") return this.notified(data.method, params)
    const { load } = this
    // A page that loaded again meanwhile did not ask, and may use the same id for something else.
    const reply = (message: Json) => load === this.load && this.post({ jsonrpc: "2.0", id, ...message })
    try {
      reply({ result: await this.answer(data.method, params) })
    } catch (e) {
      const code = e instanceof RpcError ? e.code : FAILED
      reply({ error: { code, message: e instanceof Error ? e.message : "Failed" } })
    }
  }

  private notify(method: string, params: Json) {
    this.post({ jsonrpc: "2.0", method, params })
  }

  /** What the tool got, as far as it is known, and what it brought. */
  private tellTool() {
    const { input, partial, result } = this.app
    if (!this.toldInput) this.notify(`ui/notifications/tool-input${partial ? "-partial" : ""}`, { arguments: input })
    if (!partial) this.toldInput = true
    if (this.told || result === undefined) return
    this.told = true
    if (result) this.notify("ui/notifications/tool-result", result)
    else this.notify("ui/notifications/tool-cancelled", {})
  }

  private notified(method: string, { typing, height, key, value, level, data }: Json) {
    if (method === "ui/notifications/size-changed" && typeof height === "number") this.handlers.onSize?.(height)
    if (method === "ui/notifications/request-teardown") this.handlers.onClose?.()
    if (method === "notifications/tools/list_changed" && this.hasTools && this.ready) this.tools.changed()
    // For who makes the App: a browser shows them only when it is asked to.
    if (method === "notifications/message") console.debug(`[${this.app.title}] ${String(level)}`, data)
    // Not of the spec: any other host takes no notice.
    if (method === "veynode/notifications/typing" && typeof typing === "boolean") this.handlers.onTyping?.(typing)
    if (method === "veynode/notifications/stored" && isTextOrNull(key) && isTextOrNull(value))
      this.handlers.onStored?.(key, value)
    if (method === "ui/notifications/initialized" && !this.ready)
      this.listening ??= setTimeout(() => this.tellAll(), LISTENS_MS)
  }

  private tellAll() {
    this.ready = true
    this.toldInput = false
    this.told = false
    this.tellTool()
    if (Object.keys(this.missed).length > 0) this.contextChanged(this.missed)
    this.missed = {}
    if (this.hasTools) this.tools.read()
    this.handlers.onReady?.()
  }

  private silence() {
    clearTimeout(this.listening)
    this.listening = undefined
    this.ready = false
    this.tools.end()
    for (const { giveUp } of [...this.asked.values()]) giveUp()
  }

  private async answer(method: string, params: Json): Promise<unknown> {
    switch (method) {
      case "ping":
        return {}
      case "ui/initialize": {
        // A reload shakes hands again.
        this.silence()
        this.missed = {}
        const can = isObject(params.appCapabilities) ? params.appCapabilities : {}
        this.hasTools = isObject(can.tools)
        const modes = Array.isArray(can.availableDisplayModes) ? can.availableDisplayModes : []
        if (modes.length > 0) this.handlers.onModes?.(modes.filter((one) => typeof one === "string"))
        const kept = await this.handlers.state?.()?.open()
        return {
          protocolVersion: "2026-01-26",
          hostInfo: { name: "Veynode", version: "0.0.0" },
          hostCapabilities: {
            serverTools: {},
            serverResources: {},
            openLinks: {},
            downloadFile: {},
            updateModelContext: { text: {}, structuredContent: {} },
            message: { text: {}, image: {}, ...(this.handlers.onNamedFiles && { resourceLink: {} }) },
            logging: {},
            sandbox: { permissions: this.handlers.given?.() ?? {} },
            ...(kept && { viewState: { maxBytes: kept.maxBytes } }),
          },
          hostContext: {
            ...this.context(),
            "veynode/shown": this.shown,
            ...toolInfoOf(this.app),
            // As Google Antigravity has it.
            ...(this.handlers.onWrite && { "com.google.antigravity/resources": { write: true } }),
            ...(kept && { viewState: kept.state }),
          },
        }
      }
      case "ui/set-view-state": {
        const state = this.handlers.state?.()
        if (!state) throw new RpcError(NOT_FOUND, `Not supported: ${method}`)
        await state.save(params.state)
        return {}
      }
      case "ui/request-display-mode":
        // Else it stays as it is, and hears that.
        if (params.mode === "fullscreen" && this.handlers.onExpand?.()) return { mode: "fullscreen" }
        return { mode: this.context().displayMode }
      case "ui/update-model-context": {
        const { structuredContent } = params
        const text = [textOf(params.content), isObject(structuredContent) && JSON.stringify(structuredContent)]
          .filter(Boolean)
          .join("\n")
        this.handlers.onNote(text || null)
        return {}
      }
      case "ui/message": {
        const text = textOf(params.content).trim()
        const pictures = picturesOf(params.content, this.app.title)
        const { onNamedFiles } = this.handlers
        const files = onNamedFiles ? filesNamedIn(params.content) : []
        if (!text && pictures.length + files.length === 0) return { isError: true }
        // First what can be refused: the App then says it in another way, and nothing is there twice.
        if (files.length > 0) await onNamedFiles?.(files)
        if (text || pictures.length > 0) await this.handlers.onMessage(text, pictures)
        return {}
      }
      case "ui/open-link": {
        const url = webAddress(params.url)
        if (!url) throw new RpcError(INVALID, "Only http and https addresses")
        this.handlers.onLink(url)
        return {}
      }
      case "ui/download-file":
        await this.download(params.contents)
        return {}
      case "tools/call":
        if (typeof params.name !== "string") throw new RpcError(INVALID, "Which tool?")
        return this.handlers.onCall(params.name, isObject(params.arguments) ? params.arguments : {})
      case "resources/read":
        if (typeof params.uri !== "string") throw new RpcError(INVALID, "Which resource?")
        return this.read(params.uri)
      case "com.google.antigravity/resources/write":
        await this.write(method, params)
        return {}
      // Not of the spec.
      case "veynode/edits": {
        if (typeof params.path !== "string") throw new RpcError(INVALID, "Which file?")
        const edits = this.handlers.onEdits?.(params.path)
        if (edits) return { edits: await edits }
        throw new RpcError(NOT_FOUND, `Not supported: ${method}`)
      }
      case "veynode/add-files": {
        const { onFiles } = this.handlers
        if (!onFiles) throw new RpcError(NOT_FOUND, `Not supported: ${method}`)
        const files = Array.isArray(params.files) ? params.files.flatMap(fileOf) : []
        if (files.length === 0) throw new RpcError(INVALID, "Which files?")
        onFiles(files)
        return {}
      }
      default:
        throw new RpcError(NOT_FOUND, `Not supported: ${method}`)
    }
  }

  private async read(uri: string): Promise<AppResult> {
    const result = await this.handlers.onRead(uri)
    const first = Array.isArray(result.contents) ? (result.contents[0] as unknown) : undefined
    const meta = isObject(first) && isObject(first._meta) ? first._meta : {}
    const version = meta["veynode/version"]
    if (typeof version === "string") this.versions.set(uri, version)
    return result
  }

  private async write(method: string, { uri, text, blob }: Json) {
    const { onWrite } = this.handlers
    if (!onWrite) throw new RpcError(NOT_FOUND, `Not supported: ${method}`)
    const content = typeof text === "string" ? { text } : typeof blob === "string" ? { blob } : undefined
    if (typeof uri !== "string" || !content) throw new RpcError(INVALID, "Which file, and what is to be in it?")
    const turn = this.saving.then(async () => {
      const version = this.versions.get(uri)
      if (version === undefined) throw new RpcError(INVALID, "Read the file before you save it")
      this.versions.set(uri, (await onWrite(uri, content, version)).version)
    })
    this.saving = turn.catch(() => {})
    await turn
  }

  private async download(contents: unknown) {
    const all = downloadsOf(contents)
    if (!all) throw new RpcError(INVALID, "Which files?")
    // Another site does not let this page read its files: the browser opens the address, and that asks the person.
    const links = all.flatMap((one) => (one instanceof File ? [] : (webAddress(one.uri) ?? [])))
    if (links.length > 1 || (links.length === 1 && all.length > 1))
      throw new RpcError(INVALID, "A web address has to come alone")
    if (links[0] !== undefined) return this.handlers.onLink(links[0])
    const files = await Promise.all(all.map(async (one) => (one instanceof File ? one : this.readFile(one.uri))))
    this.handlers.onSave(files)
  }

  /** One that its server has. */
  private async readFile(uri: string): Promise<File> {
    const { contents } = await this.handlers.onRead(uri)
    const file = Array.isArray(contents) ? fileOfResource({ uri, ...contents[0] }) : undefined
    if (!file) throw new Error(`There is no file at ${uri}`)
    return file
  }
}

/** Undefined: it is no address of the web. */
function webAddress(said: unknown): string | undefined {
  const url = typeof said === "string" ? URL.parse(said) : null
  return url && /^https?:$/.test(url.protocol) ? url.href : undefined
}

/** Which call an App is of: with it, one tells the agent which of several maps it speaks of. */
const toolInfoOf = ({ call, title }: ChatApp): Json =>
  // The spec wants a schema: this one says nothing of what the tool takes.
  call ? { toolInfo: { id: call.id, tool: { name: call.tool, title, inputSchema: { type: "object" } } } } : {}

function fileOf(said: unknown): GivenFile[] {
  if (!isObject(said) || typeof said.path !== "string") return []
  const { path, text, lines, diff } = said
  if (typeof text !== "string") return [{ path }]
  const [first, last] = Array.isArray(lines) ? (lines as unknown[]) : []
  const numbers = Number.isInteger(first) && Number.isInteger(last) && ([first, last] as [number, number])
  return [{ path, text, ...(numbers && { lines: numbers }), ...(diff === true && { diff }) }]
}
