import { createFileRoute } from "@tanstack/react-router"

import { later, WaitingPage } from "../shell/later"

/** Android leads here when the person shares something with the installed app: see `share_target` in the manifest. */
export const Route = createFileRoute("/share")({
  staticData: { page: { title: "Share to" } },
  component: later(async () => (await import("../features/share/SharePage")).SharePage, <WaitingPage />),
})
