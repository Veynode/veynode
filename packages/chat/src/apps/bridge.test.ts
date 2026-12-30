import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { AppBridge, type AppHandlers, type ChatApp } from "./bridge"
import { type State, ViewState } from "./view-state"

const app: ChatApp = {
  id: "a",
  title: "A",
  server: "s",
  input: { discount: 20 },
  result: { content: [{ type: "text", text: "ok" }] },
}

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

function setup(over: Partial<AppHandlers> = {}, of: ChatApp = app) {
  const posted: Record<string, unknown>[] = []
  const did: unknown[] = []
  const bridge = new AppBridge(
    of,
    {
      onCall: async (tool, args) => (did.push([tool, args]), { content: [] }),
      onRead: async (uri) => ({ contents: [{ uri }] }),
      onNote: (text) => did.push(text),
      onMessage: (text) => void did.push(text),
      onLink: (url) => did.push(url),
      onSave: (files) => did.push(...files),
      ...over,
    },
    (m) => posted.push(m),
    () => ({ displayMode: "fullscreen" }),
  )
  const request = async (method: string, params = {}) => {
    await bridge.receive({ jsonrpc: "2.0", id: 1, method, params })
    return posted.at(-1)
  }
  const notify = (method: string, params = {}) => bridge.receive({ jsonrpc: "2.0", method, params })
  const start = async () => {
    await request("ui/initialize")
    await notify("ui/notifications/initialized")
    jest.runAllTimers()
  }
  const said = () => posted.map((m) => m.method ?? "reply")
  return { bridge, posted, did, request, notify, start, said }
}

test("says nothing before the App is initialized, then input before result", async () => {
  const { bridge, posted, start, notify, said } = setup()
  bridge.contextChanged({ theme: "light" })
  expect(posted).toEqual([])
  await start()
  await notify("ui/notifications/initialized")
  expect(said()).toEqual(["reply", "ui/notifications/tool-input", "ui/notifications/tool-result"])
})

test("an App that listens only a moment after it is initialized misses nothing", async () => {
  const { bridge, request, notify, said } = setup()
  await request("ui/initialize")
  await notify("ui/notifications/initialized")
  bridge.update({ ...app })
  bridge.contextChanged({ theme: "dark" })
  expect(said()).toEqual(["reply"])
  jest.runAllTimers()
  const all = ["tool-input", "tool-result", "host-context-changed"].map((name) => `ui/notifications/${name}`)
  expect(said().slice(1)).toEqual(all)
})

test("a page that loads again before it listens is told nothing of the one before", async () => {
  const { bridge, request, notify, said } = setup()
  await request("ui/initialize")
  await notify("ui/notifications/initialized")
  bridge.restart()
  jest.runAllTimers()
  expect(said()).toEqual(["reply"])
})

test("an App is told which call it is of", async () => {
  const { request } = setup({}, { ...app, call: { id: "t", tool: "preview" } })
  expect((await request("ui/initialize"))?.result).toMatchObject({
    hostContext: { displayMode: "fullscreen", toolInfo: { id: "t", tool: { name: "preview", title: "A" } } },
  })
})

test("a result that comes later is told once, and again to an App that was loaded again", async () => {
  const { bridge, posted, start, said } = setup({}, { ...app, result: undefined })
  await start()
  expect(said()).toEqual(["reply", "ui/notifications/tool-input"])
  bridge.update(app)
  bridge.update({ ...app })
  expect(said().slice(2)).toEqual(["ui/notifications/tool-result"])
  posted.length = 0
  bridge.restart()
  bridge.contextChanged({ theme: "light" })
  expect(posted).toEqual([])
  await start()
  expect(said()).toEqual(["reply", "ui/notifications/tool-input", "ui/notifications/tool-result"])
  bridge.update({ ...app, result: null })
  expect(said()).toHaveLength(3)
})

test("an App can be looked at once it has shaken hands, each time it starts", async () => {
  const { bridge, did, request, notify, start } = setup({ onReady: () => did.push("ready") })
  await request("ui/initialize")
  expect(did).toEqual([])
  await notify("ui/notifications/initialized")
  await notify("ui/notifications/initialized")
  jest.runAllTimers()
  expect(did).toEqual(["ready"])
  bridge.restart()
  await start()
  expect(did).toEqual(["ready", "ready"])
})

test("a call that was stopped is told as that", async () => {
  const { start, said } = setup({}, { ...app, result: null })
  await start()
  expect(said().at(-1)).toBe("ui/notifications/tool-cancelled")
})

test("why a call is refused gets to the App", async () => {
  const { did, request } = setup({
    onCall: async (tool) => {
      if (tool === "no") throw new Error("The person did not allow this")
      return { content: [], structuredContent: { tool } }
    },
  })
  expect(await request("tools/call", { name: "yes" })).toMatchObject({ result: { structuredContent: { tool: "yes" } } })
  expect(await request("tools/call", { name: "no" })).toMatchObject({
    error: { message: "The person did not allow this" },
  })
  expect(await request("tools/call", {})).toMatchObject({ error: { code: -32602 } })
  expect(did).toEqual([])
})

test("what the agent should know, with its data, and nothing when it is empty", async () => {
  const { did, request } = setup()
  await request("ui/update-model-context", {
    content: [{ type: "text", text: "20%" }, { type: "image" }],
    structuredContent: { discount: 20 },
  })
  await request("ui/update-model-context", { content: [] })
  expect(did).toEqual(['20%\n{"discount":20}', null])
})

test("only web addresses are opened, and only words are said", async () => {
  const { did, request } = setup()
  expect(await request("ui/open-link", { url: "https://example.com/a" })).toMatchObject({ result: {} })
  for (const url of ["javascript:alert(1)", "file:///etc/passwd", "nothing", 7])
    expect(await request("ui/open-link", { url })).toMatchObject({ error: { code: -32602 } })
  await request("ui/message", { role: "user", content: [{ type: "text", text: " Go on " }] })
  expect(await request("ui/message", { role: "user", content: [{ type: "image" }] })).toMatchObject({
    result: { isError: true },
  })
  expect(did).toEqual(["https://example.com/a", "Go on"])
})

test("an App's message brings its pictures, also without words, and nothing that is none", async () => {
  const given: [string, File[]][] = []
  const { request } = setup({ onMessage: (text, pictures) => void given.push([text, pictures]) })
  const picture = { type: "image", data: btoa("png"), mimeType: "image/png" }
  const content = [picture, { ...picture, mimeType: "image/svg+xml" }, { ...picture, data: "%" }]
  expect(await request("ui/message", { role: "user", content })).toMatchObject({ result: {} })
  const [[text, pictures] = ["none", []]] = given
  expect([text, pictures.map(({ name, type }) => [name, type])]).toEqual(["", [["A.png", "image/png"]]])
  expect(await pictures[0]!.text()).toBe("png")
})

test("an App's message names files of the computer, where they are taken", async () => {
  const given: string[][] = []
  const content = [
    { type: "resource_link", uri: "file:///tmp/a%20b.mp4", name: "a b.mp4" },
    { type: "resource_link", uri: "https://example.com/c.mp4", name: "c.mp4" },
  ]
  const { did, request } = setup({ onNamedFiles: async (uris) => void given.push(uris) })
  expect(await request("ui/message", { role: "user", content })).toMatchObject({ result: {} })
  expect(given).toEqual([["file:///tmp/a%20b.mp4"]])
  expect(did).toEqual([])
  expect(await setup().request("ui/message", { role: "user", content })).toMatchObject({ result: { isError: true } })
})

test("files are saved with their content, under a name that leads nowhere else", async () => {
  const { did, request } = setup({
    onRead: async (uri) => ({ contents: uri === "ui://s/empty" ? [] : [{ uri, text: "read" }] }),
  })
  const download = (...contents: unknown[]) => request("ui/download-file", { contents })
  const file = (uri: string, more: object) => ({ type: "resource", resource: { uri, ...more } })
  const saved = async () => {
    const files = did.splice(0) as File[]
    return Promise.all(files.map(async (one) => [one.name, await one.text()]))
  }
  expect(
    await download(
      file("file:///export%20a.csv?x=1", { text: "ä,b", mimeType: "text/csv" }),
      file("file:///a/..%2F..%2F.zshrc", { blob: btoa("hi") }),
      file("file:///", { text: "" }),
      { type: "resource_link", uri: "ui://s/b.txt", name: "B" },
    ),
  ).toMatchObject({ result: {} })
  expect(await saved()).toEqual([
    ["export a.csv", "ä,b"],
    ["-..-.zshrc", "hi"],
    ["download", ""],
    ["b.txt", "read"],
  ])
  await download(file(`file:///${"a".repeat(300)}.json`, { text: "" }))
  expect((await saved())[0]![0]).toMatch(/^a{75}\.json$/)

  const good = file("file:///a.txt", { text: "a" })
  for (const bad of [[], [good, { type: "text", text: "a" }], [file("file:///a", { blob: "%" })], Array(17).fill(good)])
    expect(await download(...bad)).toMatchObject({ error: { code: -32602 } })
  expect(await download(good, { type: "resource_link", uri: "ui://s/empty" })).toMatchObject({ error: {} })
  expect(did).toEqual([])
})

test("a file on the web is opened there, and only by itself", async () => {
  const { did, request } = setup()
  const link = { type: "resource_link", uri: "https://example.com/q4.pdf", name: "Q4" }
  expect(await request("ui/download-file", { contents: [link] })).toMatchObject({ result: {} })
  expect(await request("ui/download-file", { contents: [link, link] })).toMatchObject({ error: { code: -32602 } })
  expect(did).toEqual(["https://example.com/q4.pdf"])
})

test("an App says how high it is, and gets more room only where there is some", async () => {
  let more = false
  const { did, request, notify } = setup({ onSize: (height) => did.push(height), onExpand: () => more })
  const { did: elsewhere, request: ask } = setup()
  await notify("ui/notifications/size-changed", { width: 300, height: 900 })
  await notify("ui/notifications/size-changed", { width: 300 })
  expect(did).toEqual([900])
  const modes = async (mode: string) => (await request("ui/request-display-mode", { mode }))?.result
  more = true
  expect(await modes("fullscreen")).toEqual({ mode: "fullscreen" })
  expect((await ask("ui/request-display-mode", { mode: "pip" }))?.result).toEqual({ mode: "fullscreen" })
  expect(elsewhere).toEqual([])
})

test("an App can put its things away before it goes", async () => {
  const { bridge, posted, start } = setup()
  await bridge.teardown()
  await start()
  const gone = bridge.teardown()
  expect(posted.at(-1)).toMatchObject({ method: "ui/resource-teardown" })
  await bridge.receive({ jsonrpc: "2.0", id: posted.at(-1)!.id, result: {} })
  await gone
})

test("unknown methods and junk", async () => {
  const { bridge, posted, request } = setup()
  await bridge.receive("hi")
  await bridge.receive({ method: "ping", id: 1 })
  expect(posted).toEqual([])
  expect(await request("sampling/createMessage")).toMatchObject({ error: { code: -32601 } })
})

test("only an App that is told of the agent's changes gets their texts", async () => {
  const edits = [{ oldText: null, newText: "a" }]
  const told = setup({ onEdits: async (path) => (path === "a.ts" ? edits : []) })
  expect(await told.request("veynode/edits", { path: "a.ts" })).toMatchObject({ result: { edits } })
  expect(await setup().request("veynode/edits", { path: "a.ts" })).toMatchObject({ error: { code: -32601 } })
})

test("only an App that may gives files to the chat, or lines of them, and nothing else counts", async () => {
  const given: unknown[] = []
  const lines = { path: "/work/a.ts", text: "-a\n+b", lines: [3, 4], diff: true }
  const files = [{ path: "/work/b.ts" }, lines, { text: "a" }, { ...lines, lines: ["3"], diff: "yes", more: 1 }]
  const { request } = setup({ onFiles: (files) => given.push(...files) })
  expect(await request("veynode/add-files", { files })).toMatchObject({ result: {} })
  expect(given).toEqual([{ path: "/work/b.ts" }, lines, { path: "/work/a.ts", text: "-a\n+b" }])
  expect(await request("veynode/add-files", { files: "a.ts" })).toMatchObject({ error: { code: -32602 } })
  expect(await setup().request("veynode/add-files", { files })).toMatchObject({ error: { code: -32601 } })
})

test("an App says whether a field in it has the focus, and nothing but yes or no counts", async () => {
  const said: boolean[] = []
  const { notify } = setup({ onTyping: (typing) => said.push(typing) })
  for (const typing of [true, "false", undefined, false]) await notify("veynode/notifications/typing", { typing })
  expect(said).toEqual([true, false])
})

test("what changes while the App shakes hands is told once it listens", async () => {
  const { bridge, posted, request, notify } = setup()
  await request("ui/initialize")
  bridge.contextChanged({ theme: "dark" })
  await notify("ui/notifications/initialized")
  jest.runAllTimers()
  expect(posted.at(-1)).toMatchObject({ method: "ui/notifications/host-context-changed", params: { theme: "dark" } })
})

test("an App is told that it is covered only once that lasts, at once when it is seen again, and as it starts", async () => {
  const { bridge, posted, request, start } = setup()
  const told = () => posted.flatMap(({ params }) => (params as Record<string, unknown>)?.["veynode/shown"] ?? [])
  await start()
  bridge.setShown(false)
  jest.advanceTimersByTime(900)
  bridge.setShown(true)
  jest.runAllTimers()
  expect(told()).toEqual([])
  bridge.setShown(false)
  jest.runAllTimers()
  bridge.setShown(false)
  jest.runAllTimers()
  expect(told()).toEqual([false])
  expect((await request("ui/initialize"))?.result).toMatchObject({ hostContext: { "veynode/shown": false } })
  await start()
  bridge.setShown(true)
  bridge.setShown(true)
  expect(told()).toEqual([false, true])
})

test("an App gets back what it kept, also what another device kept since", async () => {
  let kept = null as State
  const state = new ViewState({ read: async () => kept, write: async (next) => void (kept = next) })
  const { request } = setup({ state: () => state })
  expect(await request("ui/initialize")).toMatchObject({
    result: { hostCapabilities: { viewState: { maxBytes: 256 * 1024 } }, hostContext: { viewState: null } },
  })
  expect(await request("ui/set-view-state", { state: { tab: 2 } })).toMatchObject({ result: {} })
  expect(kept).toEqual({ tab: 2 })
  kept = { tab: 3 }
  expect(await request("ui/initialize")).toMatchObject({ result: { hostContext: { viewState: { tab: 3 } } } })
  for (const bad of ["text", [1], undefined, { a: "é".repeat(130 * 1024) }])
    expect(await request("ui/set-view-state", { state: bad })).toMatchObject({ error: { code: -32602 } })
  expect(kept).toEqual({ tab: 3 })
})

test("an App that was not told what is kept cannot write over it", async () => {
  const written: State[] = []
  const state = new ViewState({
    read: () => Promise.reject(new Error("away")),
    write: async (next) => void written.push(next),
  })
  const { request } = setup({ state: () => state })
  const { result } = (await request("ui/initialize")) as { result: Record<string, object> }
  expect(result.hostCapabilities).not.toHaveProperty("viewState")
  expect(result.hostContext).not.toHaveProperty("viewState")
  expect(await request("ui/set-view-state", { state: { tab: 2 } })).toMatchObject({ error: { code: -32603 } })
  expect(written).toEqual([])
})

test("while a state is written only the newest waits, and a new start reads after it", async () => {
  const written: State[] = []
  const ends: (() => void)[] = []
  const state = new ViewState({
    read: async () => written.at(-1) ?? null,
    write: (next) =>
      new Promise((resolve) => {
        written.push(next)
        ends.push(resolve)
      }),
  })
  await state.open()
  const saves = [1, 2, 3].map((n) => state.save({ n }))
  state.prepare()
  const opened = state.open()
  expect(written).toEqual([{ n: 1 }])
  ends[0]!()
  await saves[0]
  while (ends.length < 2) await Promise.resolve()
  expect(written).toEqual([{ n: 1 }, { n: 3 }])
  ends[1]!()
  await Promise.all(saves)
  expect(await opened).toMatchObject({ state: { n: 3 } })
})

test("an App draws while the agent still writes, and gets the input whole before the result", async () => {
  const { result, ...working } = app
  const { bridge, posted, start } = setup({}, { ...working, input: { discount: 2 }, partial: true })
  await start()
  bridge.update({ ...working, input: { discount: 20, on: ["sh"] }, partial: true })
  bridge.update(working)
  bridge.update({ ...working, result })
  const told = posted.filter(({ method }) => method).map(({ method, params }) => [method, params])
  expect(told).toEqual([
    ["ui/notifications/tool-input-partial", { arguments: { discount: 2 } }],
    ["ui/notifications/tool-input-partial", { arguments: { discount: 20, on: ["sh"] } }],
    ["ui/notifications/tool-input", { arguments: { discount: 20 } }],
    ["ui/notifications/tool-result", result],
  ])
})

test("the tools an App has in itself are known while it runs, and answer or fail for whoever calls them", async () => {
  const known: string[][] = []
  const { bridge, posted, request, notify } = setup({ onTools: (tools) => known.push(tools.map(({ name }) => name)) })
  await request("ui/initialize", { appCapabilities: { tools: { listChanged: true } } })
  await notify("ui/notifications/initialized")
  /** The App answers what it was asked last. */
  const answer = async (method: string, said: object) => {
    jest.runOnlyPendingTimers()
    const asked = posted.findLast((message) => message.method === method)
    await bridge.receive({ jsonrpc: "2.0", id: asked?.id, ...said })
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }
  jest.advanceTimersByTime(100)
  const list = { result: { tools: [{ name: "zoom", inputSchema: { type: "object" } }, { name: 5 }] } }
  await answer("tools/list", list)
  expect(known).toEqual([["zoom"]])

  const zoomed = bridge.callTool("zoom", { to: 2 })
  expect(posted.at(-1)).toMatchObject({ method: "tools/call", params: { name: "zoom", arguments: { to: 2 } } })
  await bridge.receive({ jsonrpc: "2.0", id: posted.at(-1)?.id, result: { content: [] } })
  expect(await zoomed).toEqual({ content: [] })
  await expect(bridge.callTool("wipe", {})).rejects.toThrow("does not have this tool")

  const late = bridge.callTool("zoom", {})
  bridge.restart()
  await expect(late).rejects.toThrow("closed")
  expect(known).toEqual([["zoom"], []])
})

test("an App saves over the version it has read, and one save after the other", async () => {
  const saved: unknown[] = []
  const { request } = setup({
    onRead: async (uri) => ({ contents: [{ uri, _meta: { "veynode/version": "1" } }] }),
    onWrite: async (_uri, content, version) => (saved.push([content, version]), { version: `${+version + 1}` }),
  })
  expect((await request("ui/initialize"))?.result).toMatchObject({
    hostContext: { "com.google.antigravity/resources": { write: true } },
  })
  const write = (text: string) => request("com.google.antigravity/resources/write", { uri: "f", text })
  expect(await write("early")).toMatchObject({ error: { message: "Read the file before you save it" } })
  await request("resources/read", { uri: "f" })
  await Promise.all([write("a"), write("b")])
  expect(saved).toEqual([
    [{ text: "a" }, "1"],
    [{ text: "b" }, "2"],
  ])
})
