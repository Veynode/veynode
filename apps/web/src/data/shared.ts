import { BASE } from "./hosted"
import { unsent } from "./unsent"

/** Where the service worker puts what another app shared, until the person has said which chat it is for. */
const SHARED = "veynode-shared"
const at = (name: string | number) => `${BASE}shared/${name}`

export type Shared = { text: string; files: File[] }

/** Nothing, if nothing was shared or it has gone to a chat already. */
export async function readShared(): Promise<Shared | undefined> {
  // `open` would make one.
  if (!("caches" in globalThis) || !(await caches.has(SHARED))) return undefined
  const cache = await caches.open(SHARED)
  const text = (await (await cache.match(at("text")))?.text()) ?? ""
  const files: File[] = []
  for (let i = 0; ; i++) {
    const found = await cache.match(at(i))
    if (!found) break
    const blob = await found.blob()
    files.push(new File([blob], decodeURIComponent(found.headers.get("x-name") ?? "File"), { type: blob.type }))
  }
  return text || files.length > 0 ? { text, files } : undefined
}

export async function forgetShared(): Promise<void> {
  if ("caches" in globalThis) await caches.delete(SHARED)
}

unsent.onClear(() => void forgetShared())
