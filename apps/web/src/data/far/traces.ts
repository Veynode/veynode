import { createStore, get, set } from "idb-keyval"

import { KEPT_AS } from "../hosted"
import { note } from "./connection-log"

/**
 * A phone has lost its sign-in at an update, and the gateway had not refused it. So whether somebody signed in or out
 * here is also left in several places. A start that finds nobody says what is still in each: "in" where nothing signed
 * out, and nothing where the storage is gone.
 */
const NAME = `${KEPT_AS}trace`
const KEY = "trace"

let opened: ReturnType<typeof createStore> | undefined
const store = () => (opened ??= createStore(NAME, KEY))

const PLACES = [
  {
    name: "localStorage",
    read: async () => localStorage.getItem(NAME),
    write: async (trace: string) => localStorage.setItem(NAME, trace),
  },
  {
    name: "IndexedDB",
    read: async () => await get<string>(KEY, store()),
    write: async (trace: string) => await set(KEY, trace, store()),
  },
  {
    name: "cache",
    read: async () => await (await (await caches.open(NAME)).match(KEY))?.text(),
    write: async (trace: string) => await (await caches.open(NAME)).put(KEY, new Response(trace)),
  },
]

let left: string | undefined

export function leaveTrace(state: "in" | "out"): void {
  if (state === left) return
  left = state
  const trace = `${state} ${new Date().toISOString()}`
  for (const { write } of PLACES) void write(trace).catch(() => {})
}

/** For the connection log, when nobody is signed in at the start. */
export async function noteTraces(): Promise<void> {
  const found = await Promise.all(
    PLACES.map(async ({ name, read }) => {
      const trace = await read().then(
        (trace) => trace ?? "nothing",
        () => "unreadable",
      )
      return `${name}: ${trace}`
    }),
  )
  note(`nobody is signed in, ${found.join(", ")}`)
}
