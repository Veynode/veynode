import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { Session } from "@veynode/protocol"
import { useEffect, useRef } from "react"

import { htmlSandbox } from "../../../data/html-sandbox"
import { pathFrom } from "../paths"
import { Pending } from "../Pending"
import { fileQuery } from "../queries"
import { folderOf, inlinePage } from "./page-assets"

type Props = { session: Session; path: string; html: string }

/** An HTML file as the page it is, with its style sheets and pictures from beside it, as they are when it is opened. */
export function HtmlFile({ session, path, html }: Props) {
  const { id: sessionId, cwd } = session
  const client = useQueryClient()
  const { data } = useQuery({
    queryKey: ["page", sessionId, path, html],
    queryFn: () =>
      inlinePage((file) => client.fetchQuery(fileQuery(sessionId, file)), folderOf(pathFrom(cwd, path)), html),
    gcTime: 0,
    staleTime: Infinity,
  })
  return data === undefined ? <Pending sessionId={sessionId} /> : <Frame name={path} html={data} />
}

function Frame({ name, html }: { name: string; html: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    const at = frame.current!
    const give = ({ source, data }: MessageEvent) => {
      if (source !== at.contentWindow || data?.method !== "ui/notifications/sandbox-proxy-ready") return
      const method = "ui/notifications/sandbox-resource-ready"
      at.contentWindow?.postMessage({ jsonrpc: "2.0", method, params: { html } }, "*")
    }
    addEventListener("message", give)
    Object.assign(at, htmlSandbox())
    return () => removeEventListener("message", give)
  }, [html])
  // It holds nothing that would be lost when the app starts anew.
  return (
    <iframe
      ref={frame}
      title={name}
      data-unused=""
      data-own-page=""
      sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      className="min-h-0 w-full flex-1 border-0 bg-white scheme-light"
    />
  )
}
