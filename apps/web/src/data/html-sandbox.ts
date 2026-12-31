import { type AppCsp, sandboxDocument, sandboxUrl, SHARED_SANDBOX } from "@veynode/protocol"

import { BASE, HOSTED } from "./hosted"
import { isOwnHost } from "./nodes"

/** Where the usual libraries and fonts come from. It reaches nothing else: what is in the file stays here. */
const OUTSIDE: AppCsp = {
  resourceDomains: [
    "https://cdn.jsdelivr.net",
    "https://unpkg.com",
    "https://cdnjs.cloudflare.com",
    "https://cdn.tailwindcss.com",
    "https://esm.sh",
    "https://fonts.googleapis.com",
    "https://fonts.gstatic.com",
  ],
}

/**
 * What a frame for an HTML file of the person's gets. The page of the Apps, which has an origin and rules of its own, so
 * that the file's scripts run and reach nothing of ours: on a computer under a host name for Apps, on a gateway where it
 * has it. Elsewhere it goes into the frame itself, with our rules too, which let no script of it run.
 */
export function htmlSandbox(): { src: string } | { srcdoc: string } {
  if (HOSTED)
    return { src: `${BASE.slice(0, -1)}${SHARED_SANDBOX}${new URL(sandboxUrl(location.origin, OUTSIDE)).search}` }
  const own = `http://app-${"0".repeat(16)}.localhost:${location.port}`
  // The dev server has no such page.
  if (isOwnHost(location.hostname) && !import.meta.env.DEV) return { src: sandboxUrl(own, OUTSIDE) }
  return { srcdoc: sandboxDocument(sandboxUrl(location.origin, OUTSIDE)) }
}
